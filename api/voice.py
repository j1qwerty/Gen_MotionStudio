"""Kokoro voice generation and shared caption contracts."""

from __future__ import annotations

import json
import os
import re
import socket
import subprocess
import threading
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

from . import store

router = APIRouter(prefix="/api/voice", tags=["voice"])
KOKORO_URL = "http://127.0.0.1:8000"
MEDIA = store.DATA / "media"
MEDIA.mkdir(parents=True, exist_ok=True)
_start_lock = threading.Lock()
_backend_process: subprocess.Popen | None = None


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class CaptionWord(Strict):
    start: float = Field(ge=0)
    end: float = Field(ge=0)
    text: str = Field(min_length=1, max_length=500)
    confidence: float | None = Field(default=None, ge=0, le=1)
    source: Literal["generated", "aligned", "edited"] | None = None


class CaptionCue(Strict):
    id: str = Field(min_length=1, max_length=64)
    start: float = Field(ge=0)
    end: float = Field(gt=0)
    text: str = Field(min_length=1, max_length=4000)
    speaker: str = ""
    audioRef: str = ""
    words: list[CaptionWord] = Field(default_factory=list)

    @model_validator(mode="after")
    def valid_timing(self):
        if self.end <= self.start:
            raise ValueError("Caption end must be after start")
        if any(word.end <= word.start for word in self.words):
            raise ValueError("Caption word end must be after start")
        return self


class CaptionStyle(Strict):
    id: str
    name: str
    font: str = "Arial"
    size: float = Field(default=3.5, gt=0, le=20)
    marginX: float = Field(default=5, ge=0, le=30)
    marginY: float = Field(default=9, ge=0, le=30)
    placement: Literal["top", "center", "bottom"] = "bottom"
    grouping: Literal["line", "word"] = "line"
    highlightColor: str = "#ffd166"
    fillColor: str = "#ffffff"
    outlineColor: str = "#121018"
    outlineWidth: float = Field(default=0.25, ge=0, le=3)
    shadow: bool = True
    entrance: str = "none"
    exit: str = "none"


class GenerateVoice(Strict):
    text: str = Field(min_length=1, max_length=12000)
    voice: str = Field(min_length=1, max_length=100)
    speed: float = Field(default=1, ge=0.5, le=2)
    device: Literal["cpu", "cuda"] = "cpu"
    language: str = ""
    scene: str = ""
    start: float = Field(default=0, ge=0)
    timelineStart: float = Field(default=0, ge=0)
    speaker: str = ""


def _json(url: str, body: dict | None = None, timeout: float = 15) -> dict:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        url, data=data, headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return json.loads(response.read())


def generate_voice(
    text: str,
    voice: str,
    speed: float = 1.0,
    device: str = "cpu",
    *,
    scene: str = "",
    start: float = 0,
    speaker: str = "",
    language: str = "",
    timeline_start: float = 0,
) -> dict:
    """Generate one line with local Kokoro and persist its reusable WAV asset.

    `voice` is the Kokoro voice ID (for example `af_heart` or `bf_emma`).
    Returns asset, project audio cue, caption cue, duration and Kokoro history.
    """
    req = GenerateVoice(
        text=text,
        voice=voice,
        speed=speed,
        device=device,
        scene=scene,
        start=start,
        speaker=speaker,
        language=language,
        timelineStart=timeline_start,
    )
    if req.language:
        health_info = _json(KOKORO_URL + "/api/health", timeout=3)
        available = health_info.get("voices_for_language", {}).get(req.language, [])
        if req.voice not in available:
            raise ValueError(f"Voice {req.voice} is not available for {req.language}")
    result = _json(
        KOKORO_URL + "/api/generate",
        {
            "text": req.text,
            "voice": req.voice,
            "speed": req.speed,
            "device": req.device,
        },
        timeout=300,
    )
    audio_url = result.get("audio_url")
    if not audio_url or not audio_url.startswith("/api/history/"):
        raise ValueError("Kokoro did not return a valid generated audio URL")
    with urllib.request.urlopen(KOKORO_URL + audio_url, timeout=60) as response:
        audio = response.read()
    if not audio.startswith(b"RIFF") or b"WAVE" not in audio[:16]:
        raise ValueError("Kokoro returned an invalid WAV file")
    asset_name = f"voice-{uuid.uuid4().hex[:16]}.wav"
    target = MEDIA / asset_name
    target.write_bytes(audio)
    duration = float(result.get("duration_s") or 0)
    if not duration:
        import wave

        with wave.open(str(target), "rb") as wav:
            duration = wav.getnframes() / max(1, wav.getframerate())
    src = "/media/" + asset_name
    asset = {
        "src": src,
        "name": asset_name,
        "kind": "audio",
        "source": "Kokoro",
        "license": "",
        "prompt": req.text,
        "created": datetime.now().astimezone().isoformat(timespec="seconds"),
        "missing": False,
    }
    store.put_asset(asset)
    cue_id = uuid.uuid4().hex[:12]
    cue = {
        "id": cue_id,
        "name": req.speaker or "Dialogue",
        "kind": "voice",
        "src": src,
        "scene": req.scene,
        "start": req.start,
        "trim": 0,
        "duration": duration,
        "volume": 1,
        "fade": 0,
        "loop": False,
        "muted": False,
        "prompt": {},
    }
    global_start = req.timelineStart + req.start
    tokens = re.findall(r"\S+", req.text)
    weights = [max(1, len(word.strip(".,!?;:()[]{}\"'“”‘’"))) for word in tokens]
    total_weight = sum(weights) or 1
    words, cursor = [], global_start
    for word, weight in zip(tokens, weights):
        word_end = cursor + duration * weight / total_weight
        words.append(
            {"start": cursor, "end": word_end, "text": word, "source": "generated"}
        )
        cursor = word_end
    caption = {
        "id": uuid.uuid4().hex[:12],
        "start": global_start,
        "end": global_start + duration,
        "text": req.text,
        "speaker": req.speaker,
        "audioRef": src,
        "words": words,
    }
    return {
        "asset": asset,
        "cue": cue,
        "caption": caption,
        "duration": duration,
        "kokoro": result,
    }


@router.get("/health")
def health():
    try:
        data = _json(KOKORO_URL + "/api/health", timeout=3)
        return {"available": True, **data}
    except Exception as exc:
        return {
            "available": False,
            "message": f"Kokoro is unavailable at {KOKORO_URL}: {exc}",
        }


@router.get("/voices")
def list_voices():
    try:
        info = _json(KOKORO_URL + "/api/health", timeout=3)
        return {
            "available": True,
            "voices_for_language": info.get("voices_for_language", {}),
            "voice_count": info.get("voice_count", 0),
            "sample_rate": info.get("sample_rate", 24000),
        }
    except Exception as exc:
        raise HTTPException(
            503, f"Kokoro is unavailable at {KOKORO_URL}: {exc}"
        ) from exc


@router.post("/start")
def start_backend():
    """Launch the already-installed Kokoro backend on loopback when requested."""
    global _backend_process
    try:
        return {
            "started": False,
            "health": _json(KOKORO_URL + "/api/health", timeout=3),
        }
    except Exception:
        pass
    with _start_lock:
        try:
            return {
                "started": False,
                "health": _json(KOKORO_URL + "/api/health", timeout=3),
            }
        except Exception:
            pass
        try:
            with socket.create_connection(("127.0.0.1", 8000), timeout=0.2):
                raise HTTPException(
                    409,
                    "Port 8000 is already in use by a service that is not the Kokoro API.",
                )
        except HTTPException:
            raise
        except OSError:
            pass
        kokoro_root = Path(__file__).resolve().parents[2] / "Audio" / "Kokoro"
        v1_dir = kokoro_root / "v1"
        python = kokoro_root / ".venv" / "Scripts" / "python.exe"
        if not python.is_file():
            raise HTTPException(503, f"Kokoro's installed Python is missing: {python}")
        if (
            not (kokoro_root / "config.json").is_file()
            or not (kokoro_root / "kokoro-v1_0.pth").is_file()
        ):
            raise HTTPException(
                503, f"Kokoro model files were not found under {kokoro_root}"
            )
        env = os.environ.copy()
        env.update(
            {
                "KOKORO_MODEL_DIR": str(kokoro_root),
                "KOKORO_OUTPUT_DIR": str(kokoro_root / "outputs" / "v1"),
                "KOKORO_HOST": "127.0.0.1",
                "KOKORO_PORT": "8000",
            }
        )
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        try:
            _backend_process = subprocess.Popen(
                [str(python), "-m", "backend"],
                cwd=str(v1_dir),
                env=env,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=flags,
            )
        except OSError as exc:
            raise HTTPException(503, f"Could not start Kokoro: {exc}") from exc
    for _ in range(20):
        if _backend_process and _backend_process.poll() is not None:
            raise HTTPException(
                503,
                "Kokoro backend exited while starting. Check its installed model and Python environment.",
            )
        try:
            info = _json(KOKORO_URL + "/api/health", timeout=1)
            return {"started": True, "health": info}
        except Exception:
            time.sleep(0.5)
    return {
        "started": True,
        "health": None,
        "message": "Kokoro has started. Its local health check is still loading.",
    }


@router.post("/generate")
def generate(req: GenerateVoice):
    try:
        return generate_voice(
            req.text,
            req.voice,
            req.speed,
            req.device,
            scene=req.scene,
            start=req.start,
            speaker=req.speaker,
            language=req.language,
            timeline_start=req.timelineStart,
        )
    except urllib.error.URLError as exc:
        raise HTTPException(
            503, f"Kokoro is unavailable at {KOKORO_URL}: {exc}"
        ) from exc
    except Exception as exc:
        raise HTTPException(502, f"Kokoro generation failed: {exc}") from exc
