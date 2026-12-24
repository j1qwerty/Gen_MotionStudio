"""MotionStudio scene renderer. All project supplied asset names are resolved beneath known roots."""

from __future__ import annotations

import math
import os
import re
import shutil
import subprocess
from functools import lru_cache
from pathlib import Path
from typing import Callable

import cv2
import numpy as np
import skia
from . import program,draw
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]


def _find_tool(env_var: str, default_path: str, executable: str) -> Path:
    """ADD-10: runtime paths are configurable; env var overrides, then the
    bundled Windows default, then PATH discovery."""
    env = os.environ.get(env_var)
    if env and Path(env).is_file():
        return Path(env)
    if Path(default_path).is_file():
        return Path(default_path)
    found = shutil.which(executable)
    return Path(found) if found else Path(default_path)


FFMPEG = _find_tool("MOTIONSTUDIO_FFMPEG", r"E:\programs\ffmpeg\ffmpeg-9.1-essentials_build\bin\ffmpeg.exe", "ffmpeg")
POWERSHELL = _find_tool("MOTIONSTUDIO_POWERSHELL", r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe", "powershell")


def _font_candidates(windows_path: str, linux_names: list[str]) -> Path | None:
    if Path(windows_path).is_file():
        return Path(windows_path)
    for name in linux_names:
        for base in ("/usr/share/fonts/truetype/dejavu", "/usr/share/fonts/truetype/liberation", "/usr/share/fonts"):
            candidate = Path(base) / name
            if candidate.is_file():
                return candidate
    return None


FONT_PATHS = {
    "Nirmala UI": _font_candidates(r"C:\Windows\Fonts\Nirmala.ttf", ["NotoSansDevanagari-Regular.ttf"]) or r"C:\Windows\Fonts\Nirmala.ttf",
    "Georgia": _font_candidates(r"C:\Windows\Fonts\georgia.ttf", ["DejaVuSerif.ttf", "LiberationSerif-Regular.ttf"]) or r"C:\Windows\Fonts\georgia.ttf",
    "Arial": _font_candidates(r"C:\Windows\Fonts\arial.ttf", ["DejaVuSans.ttf", "LiberationSans-Regular.ttf"]) or r"C:\Windows\Fonts\arial.ttf",
    "Impact": _font_candidates(r"C:\Windows\Fonts\impact.ttf", ["DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf"]) or r"C:\Windows\Fonts\impact.ttf",
}
ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def available() -> bool:
    return FFMPEG.is_file()


def voices() -> list[str]:
    if not POWERSHELL.is_file():
        return []
    try:
        p = subprocess.run(
            [
                str(POWERSHELL),
                "-NoProfile",
                "-Command",
                "Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.GetInstalledVoices() | ForEach-Object {$_.VoiceInfo.Name}; $s.Dispose()",
            ],
            capture_output=True,
            text=True,
            timeout=10,
        )
        return (
            [x.strip() for x in p.stdout.splitlines() if x.strip()]
            if p.returncode == 0
            else []
        )
    except Exception:
        return []


def _asset(src: str) -> Path | None:
    if not src:
        return None
    if src.startswith("/art/"):
        name = src[5:]
        base = ROOT / "web" / "public" / "art"
    elif src.startswith("/media/"):
        name = src[7:]
        base = ROOT / "data" / "media"
    else:
        return None
    if not name or Path(name).name != name:
        return None
    p = (base / name).resolve()
    return p if p.is_relative_to(base.resolve()) and p.is_file() else None


def _color(v, alpha=255):
    try:
        s = v.lstrip("#")
        return skia.ColorSetARGB(
            alpha, int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16)
        )
    except Exception:
        return skia.ColorSetARGB(alpha, 255, 255, 255)


@lru_cache(maxsize=64)
def _font(name, size):
    path = FONT_PATHS.get(name, FONT_PATHS["Georgia"])
    face = (
        skia.Typeface.MakeFromFile(str(path))
        if Path(path).exists()
        else skia.Typeface.MakeDefault()
    )
    return skia.Font(face, size)


def _load(path, at=0, cache=None):
    if path is None:
        return None
    try:
        if path.suffix.lower() in (".mp4", ".mov", ".avi", ".mkv", ".webm"):
            cache = cache if cache is not None else {}
            key = ("video", str(path))
            cap = cache.get(key)
            if cap is None:
                cap = cv2.VideoCapture(str(path))
                cache[key] = cap
            if cap.get(cv2.CAP_PROP_FRAME_COUNT) > 0:
                ix = int(max(0, at) * cap.get(cv2.CAP_PROP_FPS)) % int(
                    cap.get(cv2.CAP_PROP_FRAME_COUNT)
                )
                if int(cap.get(cv2.CAP_PROP_POS_FRAMES)) != ix:
                    cap.set(cv2.CAP_PROP_POS_FRAMES, ix)
            ok, frame = cap.read()
            if not ok:
                return None
            return Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGBA))
        key = ("still", str(path))
        if cache is not None and key in cache:
            return cache[key]
        with Image.open(path) as source:
            if source.width * source.height > 50_000_000:
                raise ValueError("Image exceeds 50 megapixels")
            image = source.convert("RGBA")
        if cache is not None:
            cache[key] = image
        return image
    except Exception:
        return None


def _ease(v, name):
    v = max(0, min(1, v))
    if name == "ease-in-out":
        return v * v * (3 - 2 * v)
    if name == "ease-out":
        return 1 - (1 - v) ** 3
    return v


def _state(layer, presets, t):
    x = y = rot = 0.0
    scale = 1.0
    alpha = 1.0
    p = presets.get(layer.get("motion"))
    if p:
        dur = max(0.001, float(p.get("duration", 1)))
        elapsed = t - float(p.get("delay", 0))
        u = (
            (elapsed % dur) / dur
            if p.get("loop") and elapsed > 0
            else max(0, min(1, elapsed / dur))
        )
        u = _ease(u, p.get("easing", "linear"))
        strength = float(p.get("intensity", 1))
        act = p.get("action", "")
        if act == "Rise":
            y += 8 * (1 - u) * strength
        elif act == "Fade":
            alpha *= u
        elif act == "Zoom":
            scale *= 1 - 0.3 * (1 - u) * strength
        elif act == "Drift":
            x += 6 * u * strength
        elif act == "Bounce":
            y += -6 * math.sin(math.pi * u) * strength
        elif act == "Spin":
            rot += 360 * u * strength
        elif act == "Keyframes":
            frames = p.get("frames") or []
            if frames:
                frames = sorted(frames, key=lambda a: float(a.get("time", 0)))
                if len(frames) == 1 or u <= frames[0]["time"]:
                    f = g = frames[0]
                    q = 0
                else:
                    i = max(
                        0,
                        min(
                            len(frames) - 2,
                            next(
                                (
                                    j
                                    for j in range(len(frames) - 1)
                                    if float(frames[j].get("time", 0))
                                    <= u
                                    <= float(frames[j + 1].get("time", 0))
                                ),
                                len(frames) - 2,
                            ),
                        ),
                    )
                    f = frames[i]
                    g = frames[i + 1]
                    span = max(
                        0.000001, float(g.get("time", 1)) - float(f.get("time", 0))
                    )
                    q = max(0, min(1, (u - float(f.get("time", 0))) / span))
                x += f.get("x", 0) + (g.get("x", 0) - f.get("x", 0)) * q
                y += f.get("y", 0) + (g.get("y", 0) - f.get("y", 0)) * q
                rot += (
                    f.get("rotation", 0)
                    + (g.get("rotation", 0) - f.get("rotation", 0)) * q
                )
                scale *= f.get("scale", 1) + (g.get("scale", 1) - f.get("scale", 1)) * q
                alpha *= (
                    f.get("opacity", 1)
                    + (g.get("opacity", 1) - f.get("opacity", 1)) * q
                )
    return x, y, rot, scale, alpha


def _draw_layer(c, l, project, preset_map, t, local, cache):
    if l.get("hidden"):
        return
    W, H = project["width"], project["height"]
    kind = l.get("type")
    x = float(l.get("x", 50)) * W / 100
    y = float(l.get("y", 50)) * H / 100
    dx, dy, rot, sc, opa = _state(l, preset_map, local)
    x += dx * W / 100
    y += dy * H / 100
    alpha = max(0, min(1, float(l.get("opacity", 1)) * opa))
    effect = preset_map.get(l.get("effect"), {}).get("action", l.get("effect", ""))
    strength = preset_map.get(l.get("effect"), {}).get("intensity", 1)
    # Bake an effect once in layer coordinates, then transform the result.
    # A full-frame Skia image filter on every title for every frame is costly.
    if effect and strength and (kind != "video" or l.get("src")):
        key = ("sprite", l["id"])
        entry = cache.get(key) if kind != "video" else None
        if entry is None:
            flat = skia.Surface(W, H)
            flat.getCanvas().clear(skia.ColorTRANSPARENT)
            static = dict(l, x=50, y=50, rotation=0, opacity=1, effect="", motion="")
            _draw_layer(flat.getCanvas(), static, project, preset_map, t, local, cache)
            pixels = np.frombuffer(
                flat.makeImageSnapshot().tobytes(), dtype=np.uint8
            ).reshape(H, W, 4)
            x0, y0, w, h = cv2.boundingRect(pixels[:, :, 3].copy())
            if not w or not h:
                return
            sigma = max(
                0.1,
                H
                * strength
                * {"Shadow": 0.0055, "Glow": 0.013, "Blur": 0.007}.get(effect, 0.001),
            )
            pad = int(sigma * 3.5 + H * 0.005 + 2)
            x0 = max(0, x0 - pad)
            y0 = max(0, y0 - pad)
            pixels = pixels[
                y0 : min(H, y0 + h + 2 * pad), x0 : min(W, x0 + w + 2 * pad)
            ].copy()
            # Native Skia N32 uses premultiplied BGRA on Windows.
            if effect == "Blur":
                pixels = cv2.GaussianBlur(pixels, (0, 0), sigma)
            elif effect == "Grayscale":
                gray = cv2.cvtColor(pixels, cv2.COLOR_BGRA2GRAY)
                pixels[:, :, :3] = cv2.addWeighted(
                    pixels[:, :, :3],
                    1 - min(1, strength),
                    cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR),
                    min(1, strength),
                    0,
                )
            elif effect in ("Shadow", "Glow"):
                mask = cv2.GaussianBlur(pixels[:, :, 3], (0, 0), sigma)
                if effect == "Shadow":
                    dy = max(1, round(0.0035 * H))
                    mask = np.roll(mask, dy, axis=0)
                    mask[:dy] = 0
                color = (
                    [40, 20, 32]
                    if effect == "Shadow"
                    else list(bytes.fromhex(l["color"][1:]))[::-1]
                )
                amount = (
                    (mask.astype(np.float32) / 255)
                    * (1 - pixels[:, :, 3].astype(np.float32) / 255)
                    * (0.52 if effect == "Shadow" else 1)
                )
                pixels = np.clip(
                    pixels + amount[:, :, None] * np.array(color + [255], np.float32),
                    0,
                    255,
                ).astype(np.uint8)
            image = skia.Image.frombytes(
                pixels.tobytes(),
                (pixels.shape[1], pixels.shape[0]),
                skia.ColorType.kBGRA_8888_ColorType,
                skia.AlphaType.kPremul_AlphaType,
            )
            entry = (image, x0 - W / 2, y0 - H / 2)
            if kind != "video":
                cache[key] = entry
        image, left, top = entry
        c.save()
        c.translate(x, y)
        c.rotate(l["rotation"] + rot)
        c.scale(sc, sc)
        paint = skia.Paint(AntiAlias=True)
        paint.setAlphaf(alpha)
        c.drawImage(
            image, left, top, skia.SamplingOptions(skia.FilterMode.kLinear), paint
        )
        c.restore()
        return
    c.save()
    c.translate(x, y)
    c.rotate(float(l.get("rotation", 0)) + rot)
    c.scale(sc, sc)
    size = max(1, float(l.get("size", 24)) * (H / 100 if kind == "text" else W / 100))
    paint = skia.Paint(
        Color=_color(l.get("color", "#ffffff"), round(alpha * 255)), AntiAlias=True
    )
    if kind == "text":
        f = _font(l.get("font"), size)
        text = str(l.get("text", ""))
        maxw = W * 0.88
        words = text.split(" ")
        lines = []
        line = ""
        for word in words:
            test = line + " " + word if line else word
            if line and f.measureText(test) > maxw:
                lines.append(line)
                line = word
            else:
                line = test
        if line:
            lines.append(line)
        step = size * 1.2
        for i, line in enumerate(lines[:12]):
            c.drawString(
                line,
                -f.measureText(line) / 2,
                (i - (len(lines) - 1) / 2) * step + size * 0.35,
                f,
                paint,
            )
    elif kind in ("circle", "box"):
        side = size
        if kind == "circle":
            c.drawCircle(0, 0, side / 2, paint)
        else:
            c.drawRoundRect(
                skia.Rect.MakeXYWH(-side / 2, -side / 2, side, side),
                side * 0.04,
                side * 0.04,
                paint,
            )
    else:
        path = _asset(l.get("src", ""))
        im = _load(path, local, cache) if path else None
        if im:
            key = ("art", str(path))
            image = cache.get(key) if kind != "video" else None
            if image is None:
                image = skia.Image.frombytes(
                    im.tobytes(),
                    im.size,
                    skia.ColorType.kRGBA_8888_ColorType,
                    skia.AlphaType.kUnpremul_AlphaType,
                )
                if kind != "video":
                    cache[key] = image
            iw, ih = im.size
            side = size
            rect = skia.Rect.MakeXYWH(
                -side / 2, -side * ih / iw / 2, side, side * ih / iw
            )
            paint.setAlphaf(alpha)
            c.drawImageRect(
                image, rect, skia.SamplingOptions(skia.FilterMode.kLinear), paint
            )
    c.restore()


def _stamp(s):
    ms = round(max(0, s) * 1000)
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    sec, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{sec:02},{ms:03}"


def _encoder_settings(project: dict) -> list[str]:
    quality = project.get("quality", "auto")
    if quality not in {"auto", "draft", "high", "master"}:
        quality = "auto"
    custom = project.get("crf")
    crf = max(0, min(51, int(custom))) if custom is not None else {"auto": 19, "draft": 28, "high": 16, "master": 12}[quality]
    preset = {"auto": "medium", "draft": "ultrafast", "high": "slow", "master": "veryslow"}[quality]
    candidates = [] if quality != "auto" or custom is not None else [
        ("h264_qsv", ["-c:v", "h264_qsv", "-preset", "faster", "-global_quality", "23"]),
        ("h264_nvenc", ["-c:v", "h264_nvenc", "-preset", "p4", "-cq", "20"]),
    ]
    for name, args in candidates:
        try:
            probe = subprocess.run([str(FFMPEG), "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=size=64x64:rate=1", "-frames:v", "1", "-an", "-c:v", name, "-f", "null", "NUL"], capture_output=True, timeout=10)
            if probe.returncode == 0:
                return args
        except Exception:
            pass
    return ["-c:v", "libx264", "-preset", preset, "-crf", str(crf)]


def _paint_caption(canvas, text: str, style: dict, width: int, height: int, words=None, at=0.0):
    if not text:
        return
    size = max(16, height * float(style.get("size", 3.5)) / 100)
    f = _font(style.get("font", "Arial"), round(size))
    max_width = width * (1 - 2 * float(style.get("marginX", 5)) / 100)
    lines, line = [], ""
    for word in text.split():
        candidate = (line + " " + word).strip()
        if line and f.measureText(candidate) > max_width:
            lines.append(line); line = word
        else:
            line = candidate
    if line:
        lines.append(line)
    fs = f.getSize(); gap = fs * 1.18; placement = style.get("placement", "bottom")
    if placement == "top":
        y = height * (float(style.get("marginY", 9)) / 100) + fs
    elif placement == "center":
        y = (height - (len(lines) - 1) * gap) / 2
    else:
        y = height * (1 - float(style.get("marginY", 9)) / 100) - (len(lines) - 1) * gap
    fill = skia.Paint(AntiAlias=True, Color=_color(style.get("fillColor", "#ffffff")))
    outline_width = float(style.get("outlineWidth", .25))
    stroke = skia.Paint(AntiAlias=True, Color=_color(style.get("outlineColor", "#121018")), Style=skia.Paint.kStroke_Style, StrokeWidth=max(1, fs * outline_width * .12))
    if style.get("grouping") == "word" and words:
        # Highlight the active editable word cue. Generated timings are estimates;
        # user/alignment edits are consumed verbatim by this renderer.
        active = next((word for word in words if float(word.get("start", 0)) <= at < float(word.get("end", 0))), None)
        token_lines, token_line, token_width = [], [], 0.0
        for word in words:
            token = str(word.get("text", ""))
            word_width = f.measureText(token + "  ")
            if token_line and token_width + word_width > max_width:
                token_lines.append(token_line); token_line = []; token_width = 0.0
            token_line.append(word); token_width += word_width
        if token_line:
            token_lines.append(token_line)
        if placement == "top":
            word_y = height * (float(style.get("marginY", 9)) / 100) + fs
        elif placement == "center":
            word_y = (height - (len(token_lines) - 1) * gap) / 2
        else:
            word_y = height * (1 - float(style.get("marginY", 9)) / 100) - (len(token_lines) - 1) * gap
        for row_index, row_words in enumerate(token_lines):
            total = sum(f.measureText(str(word.get("text", "")) + "  ") for word in row_words)
            x = max(width * float(style.get("marginX", 5)) / 100, (width - total) / 2)
            baseline = word_y + row_index * gap
            for word in row_words:
                token = str(word.get("text", ""))
                color = style.get("highlightColor", "#ffd166") if word is active else style.get("fillColor", "#ffffff")
                word_paint = skia.Paint(AntiAlias=True, Color=_color(color))
                if style.get("shadow", True):
                    canvas.drawString(token, x + 2, baseline + 3, f, skia.Paint(AntiAlias=True, Color=skia.ColorSetARGB(180, 0, 0, 0)))
                if outline_width > 0:
                    canvas.drawString(token, x, baseline, f, stroke)
                canvas.drawString(token, x, baseline, f, word_paint)
                x += f.measureText(token + "  ")
        return
    for ix, row in enumerate(lines):
        x = (width - f.measureText(row)) / 2; baseline = y + ix * gap
        if style.get("shadow", True):
            canvas.drawString(row, x + 2, baseline + 3, f, skia.Paint(AntiAlias=True, Color=skia.ColorSetARGB(180, 0, 0, 0)))
        if outline_width > 0:
            canvas.drawString(row, x, baseline, f, stroke)
        canvas.drawString(row, x, baseline, f, fill)


def render(
    project: dict,
    scene: str,
    folder: Path,
    report: Callable[[int, str], None],
    cancelled: Callable[[], bool],
):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    out = folder / "final.mp4"
    scenes = project["scenes"]
    full = not bool(scene)
    if full:
        timeline = scenes
    else:
        selected = next((s for s in scenes if s.get("id") == scene), None)
        if selected is None:
            raise ValueError("Scene not found")
        timeline = [selected]
    W = int(project["width"])
    H = int(project["height"])
    fps = int(project["fps"])
    starts = {}
    duration = 0
    for s in timeline:
        starts[s["id"]] = duration
        duration += float(s["duration"])
    total = max(1, round(duration * fps))
    preset_map = {p["id"]: p for p in project.get("presets", [])}
    cache = {}
    project_starts = {}
    project_cursor = 0.0
    for item in scenes:
        project_starts[item["id"]] = project_cursor
        project_cursor += float(item["duration"])
    timeline_start = 0.0 if full else project_starts[timeline[0]["id"]]
    subtitles = []
    caption_cues = (project.get("captionCues") or []) if project.get("captions") else []
    if caption_cues:
        for cue in sorted(caption_cues, key=lambda row: float(row.get("start", 0))):
            begin = float(cue.get("start", 0)) - timeline_start
            end = float(cue.get("end", 0)) - timeline_start
            if end <= 0 or begin >= duration:
                continue
            subtitles.append(f"{len(subtitles) + 1}\n{_stamp(max(0, begin))} --> {_stamp(min(duration, end))}\n{cue.get('text', '')}\n")
    elif project.get("captions"):
        for i, s in enumerate(timeline):
            if s.get("caption"):
                subtitles.append(
                    f"{i + 1}\n{_stamp(starts[s['id']])} --> {_stamp(starts[s['id']] + float(s['duration']))}\n{s['caption']}\n"
                )
    if subtitles:
        (folder / "captions.srt").write_text("\n".join(subtitles), encoding="utf-8")
    enc_args = _encoder_settings(project)
    proc = subprocess.Popen(
        [
            str(FFMPEG),
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "bgra",
            "-s",
            f"{W}x{H}",
            "-r",
            str(fps),
            "-i",
            "-",
            "-an",
            *enc_args,
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            str(out),
        ],
        stdin=subprocess.PIPE,
    )
    surface = skia.Surface(W, H)
    c = surface.getCanvas()
    active_scene = None
    try:
        for k in range(total):
            if cancelled():
                raise InterruptedError("Render cancelled")
            t = k / fps
            selected = next(
                (
                    s
                    for s in timeline
                    if starts[s["id"]] <= t < starts[s["id"]] + float(s["duration"])
                ),
                timeline[-1],
            )
            if selected["id"] != active_scene:
                active_scene = selected["id"]
                cache.clear()
                plan=program.plan(project,selected)
                rows=[]
            local = t - starts[selected["id"]]
            c.clear(_color(selected.get("background", "#20242b")))
            # Background cover and camera transform apply only to this scene's background.
            bg = selected.get("background")
            path = _asset(bg) if isinstance(bg, str) and bg.startswith("/") else None
            im = cache.get(("image", str(path))) if path else None
            if path and im is None:
                im = _load(path, 0, cache)
                cache[("image", str(path))] = im
            if im:
                skia_key = ("skia-background", str(path))
                image = cache.get(skia_key)
                if image is None:
                    image = skia.Image.frombytes(
                        im.tobytes(), im.size, skia.ColorType.kRGBA_8888_ColorType
                    )
                    cache[skia_key] = image
                iw, ih = im.size
                progress = local / max(float(selected["duration"]), 0.001)
                camera = selected.get("camera")
                zoom = 1 + (
                    0.12 * progress
                    if camera == "Push in"
                    else (
                        0.12 * (1 - progress)
                        if camera == "Pull out"
                        else (0.12 if camera in ("Pan left", "Pan right") else 0)
                    )
                )
                scale = max(W / iw, H / ih) * zoom
                pan = (
                    0.05 * (1 - 2 * progress)
                    if camera == "Pan left"
                    else (-0.05 * (1 - 2 * progress) if camera == "Pan right" else 0)
                )
                c.save()
                c.translate(W / 2 + pan * W, H / 2)
                c.scale(scale, scale)
                c.drawImage(
                    image,
                    -iw / 2,
                    -ih / 2,
                    skia.SamplingOptions(skia.FilterMode.kLinear),
                )
                c.restore()
            if not rows:
                times=[n/fps-starts[selected["id"]] for n in range(k,min(k+48,total)) if n/fps<starts[selected["id"]]+selected["duration"]]
                rows=program.run(dict(plan,times=times or [local]))
            row=rows.pop(0)
            if row.get("base"):
                c.save();c.scale(W/1280,H/720);draw.paint(c,row["base"]);c.restore()
            for layer in selected.get("layers", []):
                if layer["hidden"]:continue
                key=layer["id"]
                custom=row.get("motion"+key)
                effect=row.get("effect"+key)
                if custom is not None:
                    layer=dict(layer,motion="",x=layer["x"]+custom.get("x",0),y=layer["y"]+custom.get("y",0),size=layer["size"]*custom.get("scale",1),rotation=layer["rotation"]+custom.get("rotation",0),opacity=layer["opacity"]*custom.get("opacity",1))
                if effect is not None:layer=dict(layer,effect="")
                dx,dy,rot,sc,opacity=_state(layer,preset_map,local)
                def draw_item(ops):
                    c.save()
                    c.translate((layer["x"]+dx)*W/100,(layer["y"]+dy)*H/100)
                    c.rotate(layer["rotation"]+rot)
                    factor=layer["size"]*W/128000*sc
                    c.scale(factor,factor);c.translate(-640,-360)
                    alpha=max(0,min(1,layer["opacity"]*opacity))
                    if alpha<1:c.saveLayerAlpha(None,round(255*alpha))
                    draw.paint(c,ops)
                    if alpha<1:c.restore()
                    c.restore()
                if layer.get("code"):draw_item(row.get("layer"+key,[]))
                else:_draw_layer(c, layer, project, preset_map, local, local, cache)
                if effect:draw_item(effect)
            trans = selected.get("transition")
            fade = min(0.5, float(selected["duration"]) / 2)
            localframe = local
            if trans == "Fade" and localframe < fade:
                c.drawColor(
                    _color("#000000", round(255 * (1 - localframe / fade))),
                    skia.BlendMode.kSrcOver,
                )
            elif trans in ("Wipe", "Wipe up", "Curtain", "Iris") and localframe < fade:
                c.save()
                progress = max(0, localframe / fade)
                if trans == "Iris":
                    mask = skia.Path()
                    mask.addCircle(W/2, H/2, math.hypot(W,H)*progress/2)
                    c.clipPath(mask, skia.ClipOp.kDifference, True)
                else:
                    inset = W * (1-progress) / 2
                    visible = {
                        "Wipe": (0, 0, W*progress, H),
                        "Wipe up": (0, H*(1-progress), W, H),
                        "Curtain": (inset, 0, W-inset, H),
                    }[trans]
                    c.clipRect(skia.Rect.MakeLTRB(*visible), skia.ClipOp.kDifference)
                c.drawColor(_color("#000000"))
                c.restore()
            global_time = timeline_start + k / fps
            caption = next((cue for cue in caption_cues if float(cue.get("start", 0)) <= global_time < float(cue.get("end", 0))), None)
            if caption:
                styles = {row.get("id"): row for row in project.get("captionStyles", [])}
                style = styles.get(project.get("captionStyle"), {})
                _paint_caption(c, str(caption.get("text", "")), style, W, H, caption.get("words", []), global_time)
            cue_text = selected.get("caption", "")
            if not caption and not caption_cues and project.get("captions") and cue_text:
                f = _font("Arial", max(16, H * 0.035))
                tw = f.measureText(cue_text)
                py = H * 0.91
                fs = f.getSize()
                c.drawRoundRect(
                    skia.Rect.MakeXYWH(
                        (W - min(W - 40, tw + 40)) / 2,
                        py - fs * 1.15,
                        min(W - 40, tw + 40),
                        fs * 1.7,
                    ),
                    10,
                    10,
                    skia.Paint(Color=skia.ColorSetARGB(165, 0, 0, 0), AntiAlias=True),
                )
                c.drawString(
                    cue_text,
                    (W - tw) / 2,
                    py,
                    f,
                    skia.Paint(Color=_color("#ffffff"), AntiAlias=True),
                )
            arr = np.frombuffer(
                surface.makeImageSnapshot().tobytes(), dtype=np.uint8
            ).reshape(H, W, 4)
            proc.stdin.write(np.ascontiguousarray(arr).tobytes())
            if k % max(1, fps) == 0:
                report(
                    round(10 + 70 * k / total), f"Rendering frame {k + 1} of {total}"
                )
        proc.stdin.close()
    except Exception:
        try:
            proc.stdin.close()
        except Exception:
            pass
        proc.kill()
        raise
    if proc.wait() != 0:
        raise RuntimeError("FFmpeg video encoding failed")
    # TTS is generated per scene through Windows Speech; cues are assembled with FFmpeg filters.
    audio = []
    timeline_start = (
        0
        if full
        else sum(item["duration"] for item in scenes[: scenes.index(timeline[0])])
    )
    original_starts = {}
    cursor = 0
    for item in scenes:
        original_starts[item["id"]] = cursor
        cursor += item["duration"]
    for a in project.get("audio", []):
        if a.get("code") and not a.get("muted"):
            from .score import synth
            folder.joinpath("voice").mkdir(exist_ok=True)
            target=folder/"voice"/("score-"+a["id"]+".wav")
            target.write_bytes(synth(a));a=dict(a,src=str(target.resolve()))
        if a.get("muted") or not a.get("src"):
            continue
        cue = dict(a)
        local_start = (
            a["start"] + original_starts.get(a.get("scene"), 0) - timeline_start
        )
        skipped = max(0, -local_start)
        if local_start >= duration or skipped >= a["duration"]:
            continue
        cue.update(
            start=max(local_start, 0),
            trim=a["trim"] + skipped,
            duration=a["duration"] - skipped,
            skipped=skipped,
        )
        audio.append(cue)
    speech_scenes = (
        [s for s in timeline if s.get("voice")] if project.get("speech") else []
    )
    # Dialogue lines (REQ DLG-2): spoken with Windows synthesis at their scene-relative start.
    speech_lines = []
    if project.get("speech"):
        for s in timeline:
            for d in s.get("dialogue", []) or []:
                if str(d.get("text", "")).strip() and not d.get("audio"):
                    speech_lines.append(
                        {
                            "text": str(d["text"]),
                            "voice": str(d.get("voice") or ""),
                            "rate": -1 if "slow" in str(d.get("direction", "")).lower() else (1 if "quick" in str(d.get("direction", "")).lower() or "fast" in str(d.get("direction", "")).lower() else 0),
                            "_start": starts[s["id"]] + max(0, float(d.get("start", 0))),
                        }
                    )
    if speech_scenes or speech_lines:
        cfg = folder / "speech.json"
        cfg.write_text(
            __import__("json").dumps(
                {
                    "voice": project.get("voice", ""),
                    "scenes": speech_scenes,
                    "lines": [{k: v for k, v in a.items() if not k.startswith("_")} for a in speech_lines],
                }
            ),
            encoding="utf-8",
        )
        if cancelled():
            raise InterruptedError("Cancelled")
        report(83, "Generating Windows narration")
        subprocess.run(
            [
                str(POWERSHELL),
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(Path(__file__).with_name("speak.ps1")),
                "-ConfigPath",
                str(cfg),
                "-OutputPath",
                str(folder / "voice"),
            ],
            check=True,
            timeout=300,
        )
        for i, s in enumerate(speech_scenes):
            audio.append(
                {
                    "src": str(folder / "voice" / f"voice-{i + 1:02}.wav"),
                    "start": starts[s["id"]],
                    "trim": 0,
                    "volume": 1,
                    "fade": 0,
                    "duration": float(s["duration"]),
                }
            )
        for i, a in enumerate(speech_lines):
            audio.append(
                {
                    "src": str(folder / "voice" / f"line-{i + 1:02}.wav"),
                    "start": a["_start"],
                    "trim": 0,
                    "volume": 1,
                    "fade": 0,
                    "duration": max(1.0, float(duration) - a["_start"]),
                }
            )
    if audio:
        if cancelled():
            raise InterruptedError("Cancelled")
        report(89, "Mixing audio")
        inputs = ["-i", str(out)]
        filters = []
        mix = []
        for i, a in enumerate(audio):
            src = str(a["src"])
            p = _asset(src) if src.startswith("/") else None
            if p is None and not src.startswith("/"):
                candidate = Path(src).resolve()
                voice_root = (folder / "voice").resolve()
                if candidate.is_relative_to(voice_root):
                    p = candidate
            if not p or not p.exists():
                continue
            if a.get("loop"):
                inputs.extend(["-stream_loop", "-1"])
            inputs.extend(["-i", str(p)])
            n = len(mix) + 1
            slot = max(0.01, float(a.get("duration", duration)))
            fade = max(0, min(float(a.get("fade", 0)), slot / 2))
            chain = f"[{n}:a]"
            chain += f"atrim=start={float(a.get('trim', 0))}:duration={slot:.4f},asetpts=PTS-STARTPTS,volume={max(0, float(a.get('volume', 1))):.3f}"
            if fade:
                if not a.get("skipped"):
                    chain += f",afade=t=in:st=0:d={fade:.4f}"
                chain += f",afade=t=out:st={max(0, slot - fade):.4f}:d={fade:.4f}"
            delay = round(max(0, float(a.get("start", 0))) * 1000)
            filters.append(chain + f",adelay={delay}|{delay}[a{n}]")
            mix.append(f"[a{n}]")
        if mix:
            filters.append(
                "".join(mix)
                + f"amix=inputs={len(mix)}:duration=longest:normalize=0,alimiter=limit=0.96:level=0,apad,atrim=duration={duration:.4f}[m]"
            )
            subprocess.run(
                [
                    str(FFMPEG),
                    "-y",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    *inputs,
                    "-filter_complex",
                    ";".join(filters),
                    "-map",
                    "0:v:0",
                    "-map",
                    "[m]",
                    "-t",
                    str(duration),
                    "-c:v",
                    "copy",
                    "-c:a",
                    "aac",
                    "-b:a",
                    "192k",
                    "-movflags",
                    "+faststart",
                    str(folder / "mux.mp4"),
                ],
                check=True,
                timeout=900,
            )
            (folder / "mux.mp4").replace(out)
    subprocess.run(
        [
            str(FFMPEG),
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-ss",
            str(min(0.5, duration / 2)),
            "-i",
            str(out),
            "-frames:v",
            "1",
            str(folder / "cover.png"),
        ],
        check=True,
    )
    report(100, "Render complete")
