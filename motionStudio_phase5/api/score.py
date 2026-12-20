"""Render safe procedural score code to a small 24 kHz PCM WAV."""
from __future__ import annotations

import io
import math
import wave

import numpy as np

from . import program

SAMPLE_RATE = 24_000
MAX_DURATION = 180.0
MAX_EVENTS = 1_500


def synth(cue: dict) -> bytes:
    """Run ``cue['code']`` as an audio score and return stereo 16-bit WAV bytes."""
    if not isinstance(cue, dict):
        raise ValueError("Cue must be an object")
    try:
        duration = float(cue.get("duration", 0))
    except (TypeError, ValueError):
        raise ValueError("Cue duration must be a number") from None
    if not math.isfinite(duration) or duration <= 0 or duration > MAX_DURATION:
        raise ValueError("Cue duration must be greater than 0 and at most 180 seconds")
    code = cue.get("code")
    if not isinstance(code, str):
        raise ValueError("Cue code must be text")

    scene = {key: value for key, value in cue.items() if key != "code"}
    scene["duration"] = duration
    results = program.run({
        "programs": {"score": {"code": code, "kind": "audio"}},
        "scene": scene,
        "times": [0],
    })
    try:
        ops = results[0]["score"]
    except (IndexError, KeyError, TypeError):
        raise ValueError("Audio program did not return note events") from None
    if len(ops) > MAX_EVENTS:
        raise ValueError("Audio score exceeds the 1,500 note limit")

    count = int(math.ceil(duration * SAMPLE_RATE))
    mix = np.zeros(count, dtype=np.float32)
    rendered_samples = 0
    for op in ops:
        if not isinstance(op, (list, tuple)) or len(op) != 5 or op[0] != "note":
            continue
        _, start, note_duration, hz, volume = op
        try:
            start, note_duration, hz, volume = map(float, (start, note_duration, hz, volume))
        except (TypeError, ValueError):
            continue
        if not all(map(math.isfinite, (start, note_duration, hz, volume))):
            continue
        if start < 0 or note_duration <= 0 or hz < 20 or hz > 8_000 or volume < 0 or volume > 1:
            continue
        first = int(start * SAMPLE_RATE)
        length = min(int(note_duration * SAMPLE_RATE), count - first)
        if first >= count or length <= 0:
            continue
        rendered_samples += length
        if rendered_samples > count * 4:
            raise ValueError("Audio score exceeds the note rendering limit")

        t = np.arange(length, dtype=np.float32) / SAMPLE_RATE
        # A quick soft attack and a naturally fading, lightly harmonized pluck.
        attack = np.minimum(1.0, t / 0.012)
        decay = np.exp(-5.0 * t / max(note_duration, 0.06))
        phase = 2.0 * np.pi * hz * t
        tone = (np.sin(phase) + 0.28 * np.sin(2 * phase) + 0.10 * np.sin(3 * phase)) / 1.38
        mix[first:first + length] += (tone * attack * decay * volume * 0.45).astype(np.float32)

    peak = float(np.max(np.abs(mix))) if count else 0.0
    if peak > 0.92:
        mix *= 0.92 / peak
    stereo = np.repeat(mix[:, None], 2, axis=1)
    pcm = (np.clip(stereo, -1, 1) * 32767).astype("<i2").tobytes()
    output = io.BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setnchannels(2)
        wav.setsampwidth(2)
        wav.setframerate(SAMPLE_RATE)
        wav.writeframes(pcm)
    return output.getvalue()
