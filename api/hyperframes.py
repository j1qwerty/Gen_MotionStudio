"""Explicit, local-only bridge to an editable HyperFrames workspace."""

from __future__ import annotations

import html
import json
import os
import re
import shutil
import subprocess
from datetime import datetime
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Body, HTTPException
from fastapi.responses import FileResponse

from . import renderer, store

router = APIRouter(prefix="/hyperframes", tags=["hyperframes"])
ROOT = Path(__file__).resolve().parents[1]
WORKSPACES = store.DATA / "hyperframes"
PROJECT_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
VERSION = "0.10.50"
_sessions: dict[str, dict[str, Any]] = {}


def _workspace(project_id: str) -> Path:
    if not PROJECT_ID.fullmatch(project_id):
        raise HTTPException(400, "Invalid project ID")
    root = WORKSPACES.resolve()
    path = (WORKSPACES / project_id).resolve()
    if not path.is_relative_to(root):
        raise HTTPException(400, "Invalid workspace location")
    return path


def _npx() -> str | None:
    return shutil.which("npx") or shutil.which("npx.cmd")


def _child_env() -> dict[str, str]:
    env = os.environ.copy()
    ffmpeg_dir = str(renderer.FFMPEG.parent) if renderer.FFMPEG.is_file() else ""
    if ffmpeg_dir:
        env["PATH"] = ffmpeg_dir + os.pathsep + env.get("PATH", "")
    return env


def _cli(project_id: str, args: list[str], timeout: int = 180) -> dict[str, Any]:
    exe = _npx()
    if not exe:
        raise HTTPException(
            503, "Node.js npx was not found. Install Node.js, then reopen HyperFrames."
        )
    cli_args = [*args[:1], str(_workspace(project_id)), *args[1:]]
    command = [exe, "--yes", f"hyperframes@{VERSION}", *cli_args]
    try:
        if os.name == "nt" and Path(exe).suffix.lower() in (".cmd", ".bat"):
            # Use Windows argument quoting for the npx shim; no user-controlled shell text is passed.
            result = subprocess.run(
                subprocess.list2cmdline(command),
                shell=True,
                cwd=ROOT,
                env=_child_env(),
                capture_output=True,
                text=True,
                timeout=timeout,
                encoding="utf-8",
                errors="replace",
            )
        else:
            result = subprocess.run(
                command,
                cwd=ROOT,
                env=_child_env(),
                capture_output=True,
                text=True,
                timeout=timeout,
                encoding="utf-8",
                errors="replace",
            )
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(
            504, "HyperFrames took too long to respond. Check Node.js and try again."
        ) from exc
    except OSError as exc:
        raise HTTPException(503, f"Could not start HyperFrames: {exc}") from exc
    payload: dict[str, Any] = {}
    for line in reversed(result.stdout.splitlines()):
        try:
            candidate = json.loads(line)
            if isinstance(candidate, dict):
                payload = candidate
                break
        except json.JSONDecodeError:
            continue
    if result.returncode or payload.get("ok") is False:
        error = payload.get("error", {})
        message = error.get("message") if isinstance(error, dict) else ""
        message = (
            message
            or result.stderr.strip()
            or "HyperFrames could not complete the request."
        )
        raise HTTPException(502, message[-1200:])
    if not payload and args[0] != "render":
        raise HTTPException(
            502,
            "HyperFrames returned an unexpected response. Check that version 0.10.50 is available.",
        )
    return payload


def _asset_copy(src: str, dest: Path) -> str:
    if not src.startswith(("/art/", "/media/")) or ".." in src.split("/"):
        return ""
    source = (
        (ROOT / "web" / "public" / "art" / Path(src).name)
        if src.startswith("/art/")
        else (store.DATA / "media" / Path(src).name)
    )
    try:
        source = source.resolve(strict=True)
        allowed = (
            (ROOT / "web" / "public" / "art").resolve(),
            (store.DATA / "media").resolve(),
        )
        if (
            not any(source.is_relative_to(base) for base in allowed)
            or not source.is_file()
        ):
            return ""
        assets = dest / "assets"
        assets.mkdir(parents=True, exist_ok=True)
        name = re.sub(r"[^A-Za-z0-9_.-]", "_", source.name)
        target = assets / name
        if not target.exists():
            shutil.copy2(source, target)
        return "assets/" + name
    except OSError:
        return ""


def _composition(project: dict[str, Any], dest: Path) -> str:
    width = max(1, min(7680, int(project.get("width", 1920))))
    height = max(1, min(4320, int(project.get("height", 1080))))
    fps = max(1, min(240, int(project.get("fps", 30))))
    scenes = project.get("scenes") or []
    if not isinstance(scenes, list) or not scenes:
        raise HTTPException(400, "Project has no scenes to copy")
    out = [
        '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MotionStudio · HyperFrames copy</title>',
        "<style>html,body{margin:0;background:#111} [data-composition-id=root]{position:relative;overflow:hidden;background:#17151e;font-family:Arial,sans-serif} .clip{box-sizing:border-box} .ms-text{white-space:pre-wrap;line-height:1.12} video,img{object-fit:contain}</style></head><body>",
        f'<main id="root" style="width:{width}px;height:{height}px" data-composition-id="root" data-start="0" data-duration="{sum(s["duration"] for s in scenes)}" data-width="{width}" data-height="{height}" data-fps="{fps}">',
    ]
    cursor = 0.0
    for index, scene in enumerate(scenes):
        try:
            duration = max(0.1, min(3600, float(scene.get("duration", 5))))
        except (TypeError, ValueError):
            duration = 5.0
        start = cursor
        bg = str(scene.get("background") or "#20202a")
        if bg.startswith("/"):
            bgurl = _asset_copy(bg, dest)
            bgcss = (
                f"url('{html.escape(bgurl, quote=True)}') center / cover"
                if bgurl
                else "#20202a"
            )
        else:
            bgcss = bg if re.fullmatch(r"#[0-9a-fA-F]{6}", bg) else "#20202a"
        out.append(
            f'<div class="clip" data-start="{start:.3f}" data-duration="{duration:.3f}" data-track-index="0" style="position:absolute;inset:0;background:{bgcss}"></div>'
        )
        for z, layer in enumerate(scene.get("layers", [])):
            if not isinstance(layer, dict) or layer.get("hidden"):
                continue
            x, y, size = (
                float(layer.get(k, default))
                for k, default in (("x", 50), ("y", 50), ("size", 24))
            )
            x, y, size = (
                max(-200, min(300, x)),
                max(-200, min(300, y)),
                max(1, min(300, size)),
            )
            color = str(layer.get("color", "#fff"))
            if not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
                color = "#ffffff"
            style = f"position:absolute;left:{x}%;top:{y}%;transform:translate(-50%,-50%) rotate({float(layer.get('rotation', 0))}deg);opacity:{max(0, min(1, float(layer.get('opacity', 1))))};z-index:{z + 1};color:{color};font-family:Arial;font-size:{size * height / 100:.2f}px"
            src = (
                _asset_copy(str(layer.get("src", "")), dest) if layer.get("src") else ""
            )
            if layer.get("type") in ("image", "video", "character") and src:
                tag = "video" if layer.get("type") == "video" else "img"
                attrs = " muted playsinline" if tag == "video" else ""
                out.append(
                    f'<{tag} class="clip" data-start="{start:.3f}" data-duration="{duration:.3f}" data-track-index="{z + 1}" src="{html.escape(src, quote=True)}" style="{style};width:{size}%;max-width:100%;max-height:100%"{attrs}></{tag}>'
                )
            else:
                text = html.escape(str(layer.get("text", "")))
                shape = (
                    f"width:{size}%;aspect-ratio:1;background:{color};border-radius:{'50%' if layer.get('type') == 'circle' else '0'}"
                    if layer.get("type") in ("circle", "box")
                    else ""
                )
                out.append(
                    f'<div class="clip ms-text" data-start="{start:.3f}" data-duration="{duration:.3f}" data-track-index="{z + 1}" style="{style};{shape}">{text}</div>'
                )
        cursor += duration
    for index, cue in enumerate(project.get("audio", [])):
        if not isinstance(cue, dict) or cue.get("muted"):
            continue
        src = _asset_copy(str(cue.get("src", "")), dest)
        if not src:
            continue
        try:
            local_start = float(cue.get("start", 0))
            if cue.get("scene"):
                local_start += sum(
                    float(s.get("duration", 5))
                    for s in scenes[
                        : next(
                            (
                                n
                                for n, s in enumerate(scenes)
                                if s.get("id") == cue.get("scene")
                            ),
                            0,
                        )
                    ]
                )
            duration = max(0.1, min(3600, float(cue.get("duration", cursor))))
        except (TypeError, ValueError):
            local_start, duration = 0, cursor
        out.append(
            f'<audio class="clip" data-start="{local_start:.3f}" data-duration="{duration:.3f}" data-track-index="20" src="{html.escape(src, quote=True)}"></audio>'
        )
    out.extend(["</main></body></html>", ""])
    return "\n".join(out)


@router.get("/status")
def status():
    return {
        "available": bool(_npx()),
        "npx": bool(_npx()),
        "ffmpeg": renderer.FFMPEG.is_file(),
        "ffmpegPath": str(renderer.FFMPEG) if renderer.FFMPEG.is_file() else "",
        "version": VERSION,
        "message": "Ready to create or open a separate HyperFrames workspace."
        if _npx()
        else "Install Node.js to enable the HyperFrames CLI.",
    }


@router.post("/open")
def open_workspace(body: dict = Body(...)):
    project = body.get("project")
    if not isinstance(project, dict):
        raise HTTPException(400, "Project data is required")
    # Lazy import avoids the main -> router -> main import cycle while retaining
    # the same strict schema and safe-code checks used by the editor APIs.
    from .main import validate

    project = validate(project)
    project_id = str(project.get("id", ""))
    path = _workspace(project_id)
    created = False
    if path.exists():
        if not (path / "index.html").is_file():
            raise HTTPException(
                409,
                "A HyperFrames workspace already exists here but has no index.html. It was preserved; choose a new project copy.",
            )
    else:
        path.mkdir(parents=True, exist_ok=False)
        (path / "index.html").write_text(_composition(project, path), encoding="utf-8")
        (path / "motionstudio-source.json").write_text(
            json.dumps(project, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        created = True
    result = _cli(project_id, ["preview", "--background", "--no-open", "--json"])
    session = result.get("result", {})
    if isinstance(session, dict):
        _sessions[project_id] = session
    return {
        "created": created,
        "workspace": str(path),
        "url": session.get("studioUrl", ""),
        "session": session,
        "message": "A native editable copy was created."
        if created
        else "Opened the existing editable copy; MotionStudio did not replace its files.",
    }


@router.post("/stop/{project_id}")
def stop_workspace(project_id: str):
    payload = _cli(project_id, ["preview", "--stop", "--json"], timeout=60)
    _sessions.pop(project_id, None)
    return {"stopped": True, "result": payload.get("result", {})}


@router.get("/workspace/{project_id}")
def workspace_status(project_id: str):
    path = _workspace(project_id)
    return {
        "exists": (path / "index.html").is_file(),
        "running": project_id in _sessions,
        "workspace": str(path) if path.exists() else "",
    }


@router.post("/export/{project_id}")
def export_workspace(project_id: str):
    path = _workspace(project_id)
    if not (path / "index.html").is_file():
        raise HTTPException(404, "Create the HyperFrames copy before exporting")
    name = "motionstudio-" + datetime.now().strftime("%Y%m%d-%H%M%S-%f") + ".mp4"
    output = "exports/" + name
    (path / "exports").mkdir(exist_ok=True)
    _cli(project_id, ["render", "--output", str(path / output), "--json"], timeout=1800)
    file = path / output
    if not file.is_file():
        raise HTTPException(502, "HyperFrames finished without an MP4 file")
    return {"name": name, "url": f"/api/hyperframes/file/{project_id}/{name}"}


@router.get("/file/{project_id}/{filename}")
def export_file(project_id: str, filename: str):
    if not re.fullmatch(r"motionstudio-[0-9]{8}-[0-9]{6}-[0-9]{6}\.mp4", filename):
        raise HTTPException(400, "Invalid export name")
    file = _workspace(project_id) / "exports" / filename
    if not file.is_file():
        raise HTTPException(404, "Export not found")
    return FileResponse(file, filename=filename, media_type="video/mp4")
