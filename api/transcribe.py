"""Offline ASR adapters for registered MotionStudio media only."""

from __future__ import annotations

import importlib.util
import subprocess
import tempfile
import threading
import uuid
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException

from . import renderer, store

router = APIRouter(prefix="/api/transcribe", tags=["transcription"])
ROOT = Path(__file__).resolve().parents[1]
AUDIO_ROOT = ROOT.parent / "Audio"
KALAM = AUDIO_ROOT / "Kalam-base-ct2"
SRAVAANI_DIR = AUDIO_ROOT / "SraVaani-1.5"
SRAVAANI_FILE = SRAVAANI_DIR / "model-asr.fp16.ts"
_models: dict[str, Any] = {}
_model_lock = threading.Lock()
_run_lock = threading.Lock()


def _has(module: str) -> bool:
    try:
        return importlib.util.find_spec(module) is not None
    except (ImportError, ValueError):
        return False


def _adapters() -> list[dict[str, Any]]:
    whisper = _has("faster_whisper")
    transformers = _has("transformers") and _has("torch") and _has("sentencepiece")
    return [
        {
            "id": "kalam",
            "name": "Kalam-base · Hindi / English",
            "available": (KALAM / "model.bin").is_file() and whisper,
            "modelPresent": (KALAM / "model.bin").is_file(),
            "dependencies": whisper,
            "languages": ["hi", "en"],
            "license": "CC BY-NC 4.0. Non-commercial use only; not suitable for commercial work without separate permission.",
        },
        {
            "id": "sravaani",
            "name": "SraVaani 1.5 · Hindi-English",
            "available": SRAVAANI_FILE.is_file() and transformers,
            "modelPresent": SRAVAANI_FILE.is_file(),
            "dependencies": transformers,
            "languages": ["hi", "en"],
            "license": "SraVaani model card lists MIT; verify the terms attached to this local artifact. Requires local transformers, torch and sentencepiece; no model files are fetched.",
        },
    ]


@router.get("/status")
def status():
    return {
        "ffmpeg": renderer.FFMPEG.is_file(),
        "ffmpegPath": str(renderer.FFMPEG) if renderer.FFMPEG.is_file() else "",
        "adapters": _adapters(),
        "offlineOnly": True,
    }


def _asset_path(src: str) -> Path:
    if (
        not isinstance(src, str)
        or not src.startswith(("/media/", "/art/"))
        or ".." in src.split("/")
    ):
        raise HTTPException(422, "Choose registered local audio or video media")
    rows = store.rows("assets")
    record = next((a for a in rows if a.get("src") == src), None)
    if not record or record.get("kind") not in ("audio", "video"):
        raise HTTPException(
            422,
            "This audio/video file is not registered in the MotionStudio media library",
        )
    base = (
        (store.DATA / "media")
        if src.startswith("/media/")
        else (ROOT / "web" / "public" / "art")
    )
    path = (base / Path(src).name).resolve()
    if not path.is_relative_to(base.resolve()) or not path.is_file():
        raise HTTPException(404, "The registered media file is missing")
    return path


def _load_kalam():
    with _model_lock:
        if "kalam" not in _models:
            if not (KALAM / "model.bin").is_file():
                raise HTTPException(
                    503,
                    "Kalam-base model.bin is not installed in E:\\GenAI\\Audio\\Kalam-base-ct2",
                )
            if not _has("faster_whisper"):
                raise HTTPException(
                    503,
                    "The optional faster-whisper package is unavailable in this MotionStudio Python environment",
                )
            from faster_whisper import WhisperModel

            try:
                _models["kalam"] = WhisperModel(
                    str(KALAM), device="cpu", compute_type="int8", local_files_only=True
                )
            except Exception as exc:
                raise HTTPException(
                    503, f"Could not load local Kalam-base model: {exc}"
                ) from exc
        return _models["kalam"]


def _load_sravaani():
    with _model_lock:
        if "sravaani" in _models:
            return _models["sravaani"]
        if not SRAVAANI_FILE.is_file():
            raise HTTPException(
                503,
                "SraVaani model-asr.fp16.ts was not found in E:\\GenAI\\Audio\\SraVaani-1.5",
            )
        if not (_has("transformers") and _has("torch") and _has("sentencepiece")):
            raise HTTPException(
                503,
                "SraVaani requires the optional local transformers, torch and sentencepiece packages",
            )
        try:
            from transformers import AutoModel

            # The adapter/model code must already be present locally; no hub access or download is allowed.
            model = AutoModel.from_pretrained(
                str(SRAVAANI_DIR), trust_remote_code=True, local_files_only=True
            )
            if not callable(getattr(model, "transcribe", None)):
                raise RuntimeError(
                    "Local SraVaani adapter does not expose transcribe(wavs, timestamps=True)"
                )
            _models["sravaani"] = model
            return model
        except Exception as exc:
            try:
                import torch

                model = torch.jit.load(str(SRAVAANI_FILE), map_location="cpu")
                if not callable(getattr(model, "transcribe", None)):
                    raise RuntimeError(
                        "TorchScript file has no exported transcribe method"
                    )
                _models["sravaani"] = model
                return model
            except Exception as fallback:
                raise HTTPException(
                    503,
                    f"Could not load the local SraVaani adapter/model-asr.fp16.ts: {fallback}. Ensure its trusted adapter exposes model.transcribe([wav], timestamps=True).",
                ) from fallback


def _normalized(result: Any, src: str, offset: float) -> list[dict[str, Any]]:
    if not isinstance(result, (dict, list, tuple)) and hasattr(result, "hyps"):
        return _normalized({"hyps": result.hyps}, src, offset)
    if isinstance(result, dict):
        rows = (
            result.get("segments")
            or result.get("chunks")
            or result.get("results")
            or []
        )
        hyps = result.get("hyps") or []
        if hyps and not rows:
            rows = []
            for hyp in hyps:
                timestamp = (
                    hyp.get("timestamp", {})
                    if isinstance(hyp, dict)
                    else getattr(hyp, "timestamp", {})
                )
                raw_words = (
                    timestamp.get("word", [])
                    if isinstance(timestamp, dict)
                    else getattr(timestamp, "word", [])
                )
                # SraVaani emits only word spans here. Group into short caption cues
                # (up to eight words, or a four-second window) while retaining each span.
                group: list[Any] = []
                group_start = None
                for word in raw_words:
                    text = str(
                        word.get("word", "")
                        if isinstance(word, dict)
                        else getattr(word, "word", "")
                    ).strip()
                    try:
                        ws = float(
                            word.get("start")
                            if isinstance(word, dict)
                            else getattr(word, "start")
                        )
                        we = float(
                            word.get("end")
                            if isinstance(word, dict)
                            else getattr(word, "end")
                        )
                    except (TypeError, ValueError):
                        continue
                    if not text or we <= ws:
                        continue
                    if group and (len(group) >= 8 or we - float(group_start) > 4.0):
                        rows.append(
                            {
                                "start": group[0]["start"],
                                "end": group[-1]["end"],
                                "text": " ".join(w["text"] for w in group),
                                "words": group,
                            }
                        )
                        group, group_start = [], None
                    if group_start is None:
                        group_start = ws
                    group.append({"start": ws, "end": we, "text": text})
                if group:
                    rows.append(
                        {
                            "start": group[0]["start"],
                            "end": group[-1]["end"],
                            "text": " ".join(w["text"] for w in group),
                            "words": group,
                        }
                    )
        elif not rows and all(k in result for k in ("text", "start", "end")):
            rows = [result]
    elif isinstance(result, tuple):
        return _normalized(result[0], src, offset) if result else []
    else:
        rows = result
    if isinstance(rows, (list, tuple)) and rows:
        first = rows[0]
        has_bounds = (isinstance(first, dict) and "start" in first) or hasattr(
            first, "start"
        )
        has_timestamp = (isinstance(first, dict) and "timestamp" in first) or hasattr(
            first, "timestamp"
        )
        if not has_bounds and has_timestamp:
            return _normalized({"hyps": rows}, src, offset)
    if not isinstance(rows, (list, tuple)):
        rows = list(rows) if hasattr(rows, "__iter__") else []
    cues: list[dict[str, Any]] = []
    for row in rows:
        get = (
            (lambda k, d=None: row.get(k, d))
            if isinstance(row, dict)
            else (lambda k, d=None: getattr(row, k, d))
        )
        text = str(get("text", "")).strip()
        try:
            start, end = float(get("start", 0)), float(get("end", 0))
        except (TypeError, ValueError):
            continue
        if not text or end <= start:
            continue
        words: list[dict[str, Any]] = []
        raw_words = get("words", []) or []
        for word in raw_words:
            wget = (
                (lambda k, d=None: word.get(k, d))
                if isinstance(word, dict)
                else (lambda k, d=None: getattr(word, k, d))
            )
            wt = str(wget("word", wget("text", ""))).strip()
            try:
                ws, we = float(wget("start", start)), float(wget("end", end))
            except (TypeError, ValueError):
                continue
            if wt and we > ws:
                probability = wget("probability", wget("confidence", None))
                words.append(
                    {
                        "start": round(ws + offset, 3),
                        "end": round(we + offset, 3),
                        "text": wt,
                        "confidence": float(probability)
                        if probability is not None
                        else None,
                        "source": "aligned",
                    }
                )
        cues.append(
            {
                "id": uuid.uuid4().hex[:12],
                "start": round(start + offset, 3),
                "end": round(end + offset, 3),
                "text": text,
                "speaker": "",
                "audioRef": src,
                "words": words,
            }
        )
    return cues


@router.post("")
def transcribe(body: dict):
    adapter = body.get("adapter")
    if adapter not in ("kalam", "sravaani"):
        raise HTTPException(422, "Choose a supported local ASR adapter")
    language = body.get("language")
    if language not in ("hi", "en"):
        raise HTTPException(422, "Language must be Hindi (hi) or English (en)")
    try:
        offset = float(body.get("offset", 0))
    except (TypeError, ValueError):
        raise HTTPException(422, "Offset must be a number")
    if not 0 <= offset <= 86400:
        raise HTTPException(422, "Offset must be from 0 to 86400 seconds")
    src = body.get("src", "")
    source = _asset_path(src)
    if not renderer.FFMPEG.is_file():
        raise HTTPException(
            503, "FFmpeg is required to prepare local media for transcription"
        )
    with tempfile.TemporaryDirectory(prefix="motionstudio-asr-") as temp:
        wav = Path(temp) / "audio.wav"
        try:
            converted = subprocess.run(
                [
                    str(renderer.FFMPEG),
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-nostdin",
                    "-y",
                    "-i",
                    str(source),
                    "-vn",
                    "-ac",
                    "1",
                    "-ar",
                    "16000",
                    "-c:a",
                    "pcm_s16le",
                    str(wav),
                ],
                capture_output=True,
                text=True,
                timeout=300,
            )
        except subprocess.TimeoutExpired as exc:
            raise HTTPException(504, "FFmpeg audio preparation timed out") from exc
        if converted.returncode or not wav.is_file():
            raise HTTPException(
                422, "Could not extract audio from this local media file"
            )
        try:
            with _run_lock:
                if adapter == "kalam":
                    model = _load_kalam()
                    segments, _ = model.transcribe(
                        str(wav),
                        language=language,
                        word_timestamps=True,
                        suppress_blank=False,
                    )
                    rows = list(segments)
                else:
                    model = _load_sravaani()
                    rows = model.transcribe(
                        [str(wav)],
                        timestamps=True,
                        **(
                            {"languages": ["hi"], "allow_latin": True}
                            if language == "hi"
                            else {}
                        ),
                    )
            cues = _normalized(rows, src, offset)
            if rows and not cues:
                raise HTTPException(
                    502,
                    "The local adapter returned speech without usable timestamps. Check its version and word-timestamp output, then retry.",
                )
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(502, f"Local transcription failed: {exc}") from exc
    return {
        "adapter": adapter,
        "language": language,
        "cues": cues,
        "count": len(cues),
        "offset": offset,
        "offline": True,
    }
