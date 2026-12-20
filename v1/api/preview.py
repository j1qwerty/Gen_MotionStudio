"""Standalone preview routes (studio-prompt.md section 12, Phase 4, REQ CLI-3).

A lightweight preview surface for ANY element kind (character, style, scene
template, animation, effect, sound, dialogue, palette, full project scene)
that the CLI links to and that can be shared locally — without opening the
full editor. The page itself is `web-astra/preview.html` (built into
`web-astra/dist/preview.html`); these routes feed it.

Every route is read-only and reuses the same project model / program engine
as the rest of the app (REQ CLI-4: one model, one API).
"""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse, Response

from . import elements, program, store

router = APIRouter(tags=["preview"])

ROOT = Path(__file__).resolve().parent.parent
PREVIEW_TIMES = [round(i * 0.6, 3) for i in range(11)]  # 0..6 s for 6 s elements


@router.get("/preview/{rest:path}")
def preview_page(rest: str):
    """Serve the lightweight preview page for any /preview/… URL."""
    page = ROOT / "web-astra/dist/preview.html"
    if page.is_file():
        return FileResponse(page, media_type="text/html")
    raise HTTPException(
        404,
        "The standalone preview page is not built yet. Run the frontend build "
        "(setup.ps1 or `pnpm --dir web-astra build`) and retry.",
    )


@router.get("/api/jobs/{jid}")
def job_status(jid: str):
    """Single job record (lightweight status polling for the preview page/CLI)."""
    j = store.get_job(jid)
    if not j:
        raise HTTPException(404, f"Job {jid!r} not found")
    slim = {k: v for k, v in j.items() if k != "project"}
    slim["projectId"] = (j.get("project") or {}).get("id")
    return slim


@router.get("/api/preview/element/{id}")
def preview_element(id: str):
    """Preview payload for a library element of any kind (draw, motion, audio, data)."""
    doc = store.get_element(id)
    if not doc:
        raise HTTPException(404, f"Element {id!r} not found")
    out = {"element": doc, "times": PREVIEW_TIMES}
    kind = elements.CODE_KIND.get(doc.get("kind", ""), doc.get("kind", ""))
    code = doc.get("code", "")
    if doc.get("kind") == "palette":
        out["palette"] = (doc.get("data") or {}).get("colors", [])
        return out
    if doc.get("kind") == "dialogue":
        out["dialogue"] = (doc.get("data") or {}).get("lines", [])
        return out
    if not code.strip():
        return out
    duration = float((doc.get("data") or {}).get("duration") or 6)
    if kind == "audio":
        out["sound"] = {"code": code, "duration": duration}
        return out
    item = dict(code=code, kind=kind, duration=duration, delay=0, loop=False)
    data = dict(
        programs={"base": item},
        scene=dict(name=doc.get("name", "Preview"), duration=duration, index=0,
                   total=1, style="", voice="", caption="", prompt="", dialogue=[]),
        offset=0, times=PREVIEW_TIMES,
    )
    try:
        out["rows"] = program.run(data)
    except Exception as e:
        out["error"] = str(e)
    return out


@router.get("/api/preview/sound/{id}")
def preview_sound(id: str):
    """WAV synthesis of a sound element's score program, for direct playback."""
    from .score import synth

    doc = store.get_element(id)
    if not doc:
        raise HTTPException(404, f"Element {id!r} not found")
    code = doc.get("code", "")
    if not code.strip():
        raise HTTPException(422, "This sound element has no score code.")
    duration = float((doc.get("data") or {}).get("duration") or 12)
    cue = dict(code=code, kind="music", src="", scene="", start=0, trim=0,
               duration=duration, volume=1, fade=0, loop=False,
               id=doc.get("id", ""), name=doc.get("name", ""))
    try:
        return Response(synth(cue), media_type="audio/wav")
    except Exception as e:
        raise HTTPException(422, str(e))


@router.get("/api/preview/scene/{pid}/{sid}")
def preview_scene(pid: str, sid: str):
    """Preview payload for one project scene: program rows when it is code-scripted."""
    p = store.get_project(pid)
    if not p:
        raise HTTPException(404, f"Project {pid!r} not found")
    target = next((s for s in p.get("scenes", []) if s.get("id") == sid), None)
    if target is None:
        raise HTTPException(404, f"Scene {sid!r} not found")
    out = {
        "project": {"id": p.get("id"), "name": p.get("name"),
                    "width": p.get("width"), "height": p.get("height"), "fps": p.get("fps")},
        "scene": target,
        "times": [round(i * target.get("duration", 5) / 10, 3) for i in range(11)],
    }
    try:
        out["rows"] = program.run(dict(program.plan(p, target), times=out["times"]))
        out["scripted"] = bool(out.get("rows"))
    except Exception as e:
        out["scripted"] = False
        out["error"] = str(e)
    if not out.get("scripted"):
        out["note"] = (
            "This scene is composed visually (no code programs). Use the render "
            "action to produce a video preview."
        )
    return out


@router.get("/api/preview/project/{pid}")
def preview_project(pid: str):
    """Project summary with scene list, latest render, and preview links."""
    p = store.get_project(pid)
    if not p:
        raise HTTPException(404, f"Project {pid!r} not found")
    jobs = [j for j in store.rows("jobs")
            if (j.get("project") or {}).get("id") == pid and j.get("status") == "done"]
    jobs.sort(key=lambda j: j.get("created", ""), reverse=True)
    latest = jobs[0] if jobs else None
    return {
        "project": {
            "id": p.get("id"), "name": p.get("name"), "width": p.get("width"),
            "height": p.get("height"), "fps": p.get("fps"),
            "duration": round(sum(s.get("duration", 0) for s in p.get("scenes", [])), 3),
        },
        "scenes": [
            {"id": s.get("id"), "name": s.get("name"), "duration": s.get("duration", 0)}
            for s in p.get("scenes", [])
        ],
        "latestRender": (
            {"id": latest["id"], "files": latest.get("files", [])} if latest else None
        ),
    }
