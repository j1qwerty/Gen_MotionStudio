"""Project planning, generation runs and local scheduled workflow execution."""

from __future__ import annotations

import copy
import json
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from . import casting, generation, store, narration

router = APIRouter(prefix="/api/planning", tags=["planning"])
ROOT = Path(__file__).resolve().parent.parent
_lock = threading.RLock()
_scheduler_started = False
_claimed: set[str] = set()


class RunIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    project: dict
    action: Literal["script", "storyboard", "scene", "auto", "narrate", "render"] = (
        "auto"
    )
    sceneId: str = ""
    instructions: str = ""
    providerId: str = ""
    toolId: str = ""
    model: str = ""
    render: bool = False
    at: str | None = None
    repeat: Literal["once", "daily", "weekly"] = "once"
    parentId: str = ""
    skill: str = ""
    pastedReply: str = Field(default="", max_length=400000)


def _now():
    return datetime.now(timezone.utc).isoformat()


def _path(run_id: str) -> Path:
    if not run_id or not all(c.isalnum() or c in "_-" for c in run_id):
        raise HTTPException(400, "Invalid run id")
    return store.chat_directory() / f"{run_id}.json"


def _save(run: dict):
    with _lock:
        p = _path(run["id"])
        if p.exists():
            current = json.loads(p.read_text("utf-8"))
            if (
                current.get("status") == "cancelled"
                and run.get("status") != "cancelled"
            ):
                return False
        tmp = p.with_suffix(".tmp")
        tmp.write_text(json.dumps(run, ensure_ascii=False, indent=2), "utf-8")
        tmp.replace(p)
        return True


def _load(run_id: str) -> dict | None:
    p = _path(run_id)
    return json.loads(p.read_text("utf-8")) if p.exists() else None


def _log(run_id: str, role: str, text: str):
    with (store.chat_directory() / f"run-{run_id}.jsonl").open(
        "a", encoding="utf-8"
    ) as f:
        f.write(
            json.dumps(
                {"at": _now(), "role": role, "text": generation._transcript_safe(text)},
                ensure_ascii=False,
            )
            + "\n"
        )


def _prompt(
    project: dict, action: str, scene_id: str, instructions: str, skill: str = ""
) -> str:
    plan = project.get("plan") or {}
    scene = next(
        (s for s in project.get("scenes", []) if s.get("id") == scene_id), None
    )
    refs = plan.get("refs", [])
    library = casting.snapshot.get()
    if library is None:
        library = casting.freeze(project)
    resolved = []
    for ref in refs:
        if isinstance(ref, str) and ref.startswith(("/media/", "/art/")):
            media = library.get(ref, {})
            resolved.append(
                {
                    "src": ref,
                    "kind": media.get("kind", "media asset"),
                    "name": media.get("name", ""),
                }
            )
        elif isinstance(ref, str):
            element = library.get(ref)
            if element:
                element = {
                    k: element.get(k)
                    for k in ("name", "kind", "description", "tags", "version")
                }
            resolved.append(
                {"id": ref, "element": element}
                if element
                else {"id": ref, "missing": True}
            )
        else:
            resolved.append(ref)
    common = [
        "You are MotionStudio's video story planner. Return only the requested content.",
        f"Project: {project.get('name', 'Untitled')} ({project.get('width')}x{project.get('height')} at {project.get('fps')} fps)",
        f"Target duration: {plan.get('targetSeconds') or sum(float(s.get('duration', 0)) for s in project.get('scenes', []))} seconds",
        f"Brief: {plan.get('brief', '')}",
        f"Language: {plan.get('language') or 'English'}",
        f"Selected library references and available code/data: {json.dumps(resolved, ensure_ascii=False)}",
        f"Pinned feedback notes (only included notes): {json.dumps([n for n in plan.get('notes', []) if n.get('include', True)], ensure_ascii=False)}",
        f"User instructions: {instructions or '(none)'}",
    ]
    skill = skill or plan.get("skill", "")
    if skill:
        common.append("Workflow skill guidance (user supplied): " + skill[:12000])
    if plan.get("kokoroVoice"):
        common.append(
            "Kokoro narration requested: include clear spoken dialogue text for every scene, suitable for local narration generation."
        )
    if action != "script":
        common.append(
            'Use compact JSON. Scene duration is in seconds. Use "part" only on the first scene of a chapter. '
            "Colors must be #RRGGBB. Camera is Still, Push in, Pull out, Pan left or Pan right. "
            "Transition is Cut, Fade, Wipe, Wipe up, Curtain or Iris. Layer positions are center percentages, "
            "size is a percentage, opacity is 0..1. Use fonts Arial, Georgia or Impact. "
            'Example layer {"type":"text","text":"Welcome","size":7,"x":50,"y":40,"color":"#ffffff"}. '
            'Example dialogue [{"speaker":"Host","text":"Welcome","start":0}]. '
            "Use the supplied library IDs or media paths in use. Never invent code, motion, effect or style IDs. "
            "Use an empty string for code unless preserving a supplied drawing program. "
            "Return visually varied, editable compositions. Fit all scenes into the target duration."
        )
    if action == "script":
        common += [
            "Write a concise, production-ready audiovisual script with scene headings, action, narration/dialogue, and timing. Preserve the brief and target duration.",
            "Existing script for revision: " + str(plan.get("script", "")),
        ]
    elif action == "scene":
        if scene is None:
            raise HTTPException(422, "Scene not found in project")
        common += [
            "Revise only the requested scene. Return one complete JSON scene object with id, name, duration, background, style, styles, camera, transition, prompt, voice, caption, code, layers, dialogue. Keep its id and project ids stable. Use valid layer objects matching the supplied project. Include a `use` array of selected reference IDs for items that scene needs.",
            "Scene: " + json.dumps(scene, ensure_ascii=False),
            "Project scene list: "
            + json.dumps(project.get("scenes", []), ensure_ascii=False),
        ]
    elif action == "storyboard":
        common += [
            "Create a usable visual storyboard as a JSON array of scene objects. Use visual scene prompts, concise captions, and dialogue only where useful. Each scene object must contain id, name, duration, background, style, styles, camera, transition, prompt, voice, caption, code, layers, dialogue. Preserve existing scene IDs by order where possible; use IDs scene1, scene2... for new scenes. Include `use` arrays of selected reference IDs each scene needs. Layers use type text/image/character/circle/box/video and standard MotionStudio layer fields. Do not invent asset paths; use text/shape layers and colors.",
            "Current scenes: "
            + json.dumps(project.get("scenes", []), ensure_ascii=False),
            "Script: " + str(plan.get("script", "")),
        ]
    else:
        common += [
            "Produce a complete editable MotionStudio Project JSON object based on this project. Preserve all project metadata and IDs. Populate plan.script if missing, then create coherent visual scenes with captions/dialogue/layers. Do not include markdown fences.",
            "Current project JSON: " + json.dumps(project, ensure_ascii=False),
        ]
    return "\n\n".join(common)


def _validate(project: dict) -> dict:
    from .main import validate

    return validate(project)


def _generate(stage: str, prompt: str, req: RunIn) -> dict:
    if req.pastedReply:
        return {"text": req.pastedReply.strip(), "model": "Pasted reply"}
    if len(prompt) > 120000:
        raise ValueError(
            "The story context exceeds 120,000 characters. Reduce references or revise a single scene."
        )
    result = generation.run_generation(
        generation.GenerateRequest(
            stage,
            prompt,
            backend="tool" if req.toolId else ("provider" if req.providerId else ""),
            provider_id=req.providerId,
            tool_id=req.toolId,
            model=req.model,
            max_tokens=8192,
            context={
                "projectId": req.project.get("id", ""),
                "parentId": req.parentId,
                "planning": True,
            },
        )
    )
    if not result.get("text", "").strip():
        raise ValueError("The selected model returned an empty response.")
    return result


def _json(text: str):
    v = generation.extract_json(text)
    if v is None:
        raise ValueError("The model did not return valid JSON.")
    return v


def _normalize_scenes(project: dict, proposed: list) -> list:
    """Accept concise storyboard rows and expand them to strict v1 scenes."""
    current = project.get("scenes", [])
    known_styles = {s.get("id") for s in project.get("styles", [])}
    occupied = {s.get("id") for s in current}
    occupied.update(
        x.get("id")
        for key in ("styles", "presets", "characters", "audio", "templates")
        for x in project.get(key, [])
        if isinstance(x, dict)
    )
    occupied.update(l.get("id") for s in current for l in s.get("layers", []))
    out = []
    for i, raw in enumerate(proposed):
        if not isinstance(raw, dict):
            raise ValueError(f"Storyboard scene {i + 1} must be an object.")
        old = current[i] if i < len(current) else {}
        sid = old.get("id") or (
            raw.get("id")
            if raw.get("id") and raw.get("id") not in occupied
            else f"scene{i + 1}"
        )
        if not old:
            suffix = 2
            base = sid
            while sid in occupied:
                sid = f"{base}_{suffix}"
                suffix += 1
        occupied.add(sid)
        scene = {
            "part": raw.get("part", old.get("part", "")),
            "code": raw.get("code", old.get("code", "")),
            "id": sid,
            "name": str(raw.get("name", old.get("name", f"Scene {i + 1}"))),
            "duration": float(raw.get("duration", old.get("duration", 5))),
            "background": raw.get("background", old.get("background", "#26334A")),
            "style": raw.get("style", old.get("style", "")),
            "styles": raw.get("styles", old.get("styles", [])),
            "camera": raw.get("camera", old.get("camera", "Still")),
            "transition": raw.get("transition", old.get("transition", "Cut")),
            "prompt": raw.get("prompt", raw.get("visual", old.get("prompt", ""))),
            "voice": raw.get("voice", old.get("voice", "")),
            "caption": raw.get("caption", old.get("caption", "")),
            "layers": raw.get("layers", old.get("layers", [])),
            "dialogue": raw.get("dialogue", old.get("dialogue", [])),
        }
        if scene["style"] not in known_styles:
            scene["style"] = ""
        scene["styles"] = [x for x in scene["styles"] if x in known_styles]
        layers = []
        for j, item in enumerate(scene["layers"]):
            if not isinstance(item, dict):
                continue
            layer = {
                "origin": item.get("origin", ""),
                "wink": item.get("wink", False),
                "code": item.get("code", ""),
                "id": item.get("id") or f"{sid}_layer{j + 1}",
                "name": item.get("name", f"Layer {j + 1}"),
                "type": item.get("type", "text"),
                "text": item.get("text", ""),
                "src": item.get("src", ""),
                "x": float(item.get("x", 50)),
                "y": float(item.get("y", 50)),
                "size": float(item.get("size", 8)),
                "rotation": float(item.get("rotation", 0)),
                "opacity": float(item.get("opacity", 1)),
                "color": item.get("color", "#FFFFFF"),
                "font": item.get("font", "Arial"),
                "motion": item.get("motion", ""),
                "effect": item.get("effect", ""),
                "hidden": bool(item.get("hidden", False)),
            }
            layers.append(layer)
        if not layers:
            label = scene["caption"] or scene["name"]
            layers.append(
                {
                    "origin": "",
                    "code": "",
                    "id": f"{sid}_title",
                    "name": "Scene title",
                    "type": "text",
                    "text": label,
                    "src": "",
                    "x": 50,
                    "y": 50,
                    "size": 8,
                    "rotation": 0,
                    "opacity": 1,
                    "color": "#FFFFFF",
                    "font": "Arial",
                    "motion": "",
                    "effect": "",
                    "hidden": False,
                }
            )
        scene["layers"] = layers
        lines = []
        for j, item in enumerate(scene["dialogue"]):
            if not isinstance(item, dict):
                continue
            lines.append(
                {
                    "language": item.get("language", ""),
                    "speed": float(item.get("speed", 1)),
                    "audio": item.get("audio", ""),
                    "id": item.get("id") or f"{sid}_dialogue{j + 1}",
                    "speaker": item.get("speaker", "Narrator"),
                    "text": item.get("text", ""),
                    "direction": item.get("direction", ""),
                    "start": float(item.get("start", 0)),
                    "voice": item.get("voice", ""),
                }
            )
        scene["dialogue"] = lines
        out.append(scene)
    if not out:
        raise ValueError("Storyboard must contain at least one scene.")
    out = casting.bind_references(project, out, proposed)
    return out


def _replace_scenes(project: dict, proposed: list) -> dict:
    candidate = copy.deepcopy(project)
    scenes = _normalize_scenes(candidate, proposed)
    scene_ids = {scene["id"] for scene in scenes}
    candidate["scenes"] = scenes
    # Keep project audio cues whose scene survived, plus project-wide cues.
    candidate["audio"] = [
        cue
        for cue in candidate.get("audio", [])
        if not cue.get("scene") or cue.get("scene") in scene_ids
    ]
    narration.reflow_captions(candidate, narration.cue_offsets(project))
    return candidate


def _execute(run: dict, body: RunIn):
    with _lock:
        persisted = _load(run["id"])
        if persisted and persisted.get("status") == "cancelled":
            return
        run["status"] = "running"
        if not _save(run):
            return
    _log(run["id"], "user", body.instructions or f"Run {body.action}")
    project = copy.deepcopy(body.project)
    steps = run["steps"]
    try:
        action = body.action
        if action == "auto":
            plan = project.setdefault("plan", {})
            if not plan.get("script", "").strip():
                p = _prompt(project, "script", "", body.instructions, body.skill)
                step = {"name": "script", "prompt": p, "text": ""}
                steps.append(step)
                if not _save(run):
                    return
                try:
                    out = _generate("video", p, body)
                    step.update(text=out["text"], model=out.get("model", ""))
                    plan["script"] = out["text"]
                    _log(run["id"], "assistant", out["text"])
                except Exception as e:
                    step["error"] = str(e)
                    raise
            action = "storyboard"
        if action in ("narrate", "render"):
            candidate = project
        elif action == "script":
            p = _prompt(project, action, body.sceneId, body.instructions, body.skill)
            step = {"name": "script", "prompt": p, "text": ""}
            steps.append(step)
            if not _save(run):
                return
            out = _generate("video", p, body)
            step.update(text=out["text"], model=out.get("model", ""))
            project.setdefault("plan", {})["script"] = out["text"]
            candidate = _validate(project)
        elif action == "storyboard":
            p = _prompt(project, action, body.sceneId, body.instructions, body.skill)
            step = {"name": "storyboard", "prompt": p, "text": ""}
            steps.append(step)
            if not _save(run):
                return
            out = _generate("video", p, body)
            step.update(text=out["text"], model=out.get("model", ""))
            _log(run["id"], "assistant", out["text"])
            scenes = _json(out["text"])
            if isinstance(scenes, dict):
                scenes = scenes.get("scenes")
            if not isinstance(scenes, list):
                raise ValueError("Storyboard reply must be a JSON array of scenes.")
            candidate = _replace_scenes(project, scenes)
            candidate = _validate(candidate)
        elif action == "scene":
            p = _prompt(project, action, body.sceneId, body.instructions, body.skill)
            step = {"name": "scene", "prompt": p, "text": ""}
            steps.append(step)
            if not _save(run):
                return
            out = _generate("scene", p, body)
            step.update(text=out["text"], model=out.get("model", ""))
            _log(run["id"], "assistant", out["text"])
            scene = _json(out["text"])
            scene = scene.get("scene", scene) if isinstance(scene, dict) else scene
            if not isinstance(scene, dict) or scene.get("id") != body.sceneId:
                raise ValueError(
                    "Scene reply must be one scene object retaining the selected id."
                )
            candidate = copy.deepcopy(project)
            target = next(s for s in candidate["scenes"] if s["id"] == body.sceneId)
            normalized = _normalize_scenes({**candidate, "scenes": [target]}, [scene])[
                0
            ]
            normalized["id"] = body.sceneId
            candidate["scenes"] = [
                normalized if s["id"] == body.sceneId else s
                for s in candidate["scenes"]
            ]
            narration.reflow_captions(candidate, narration.cue_offsets(project))
            candidate = _validate(candidate)
        else:
            raise ValueError(f"Unsupported planning action: {action}")
        persisted = _load(run["id"])
        if persisted and persisted.get("status") == "cancelled":
            run["status"] = "cancelled"
            run["updated"] = _now()
            _save(run)
            return
        run["candidate"] = copy.deepcopy(candidate)
        if body.action in ("auto", "narrate") and (candidate.get("plan") or {}).get(
            "kokoroVoice"
        ):
            steps.append(
                {
                    "name": "narration",
                    "model": "Kokoro",
                    "prompt": candidate["plan"]["kokoroVoice"],
                    "text": "",
                }
            )
            if not _save(run):
                return
            candidate = _validate(
                narration.narrate(
                    candidate,
                    cancelled=lambda: (
                        (_load(run["id"]) or {}).get("status") == "cancelled"
                    ),
                )
            )
            spoken = sum(
                1
                for s in candidate["scenes"]
                for line in s["dialogue"]
                if line["text"].strip()
            )
            steps[-1]["text"] = f"Generated {spoken} spoken cues."
        persisted = _load(run["id"])
        if persisted and persisted.get("status") == "cancelled":
            run["status"] = "cancelled"
            run["updated"] = _now()
            _save(run)
            return
        run["candidate"] = candidate
        if body.action == "render" or (body.render and body.action != "script"):
            from . import main

            with _lock:
                persisted = _load(run["id"])
                if persisted and persisted.get("status") == "cancelled":
                    run["status"] = "cancelled"
                    run["updated"] = _now()
                    _save(run)
                    return
                job = main.queue(main.JobReq(project=candidate, scene=""))
                run["jobId"] = job["id"]
        run["status"] = "done"
    except Exception as e:
        persisted = _load(run["id"])
        run["status"] = (
            "cancelled"
            if persisted and persisted.get("status") == "cancelled"
            else "failed"
        )
        run["error"] = "" if run["status"] == "cancelled" else str(e)
        if steps and not steps[-1].get("error"):
            steps[-1]["error"] = str(e)
        _log(run["id"], "error", str(e))
    run["updated"] = _now()
    _save(run)


def _parse_at(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        d = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if d.tzinfo is None:
            raise ValueError
        return d.astimezone(timezone.utc)
    except ValueError:
        raise HTTPException(
            422, "at must be an ISO timestamp with timezone (UTC recommended)"
        )


@router.post("/{pid}/prompt")
def preview_prompt(pid: str, body: RunIn):
    if body.action in ("narrate", "render"):
        raise HTTPException(
            422, "This step uses the current story directly without an AI prompt."
        )
    if body.project.get("id") != pid:
        raise HTTPException(422, "Project id mismatch")
    body = body.model_copy(update={"project": _validate(body.project)})
    action = (
        body.action
        if body.action != "auto"
        else (
            "script"
            if not (body.project.get("plan") or {}).get("script")
            else "storyboard"
        )
    )
    return {
        "prompt": _prompt(
            body.project, action, body.sceneId, body.instructions, body.skill
        )
    }


@router.post("/{pid}/run")
def start_run(pid: str, body: RunIn):
    if body.project.get("id") != pid:
        raise HTTPException(422, "Project id mismatch")
    body = body.model_copy(update={"project": _validate(body.project)})
    at = _parse_at(body.at)
    if body.pastedReply and (
        body.action not in ("scene", "storyboard", "script") or at or body.render
    ):
        raise HTTPException(422, "Pasted replies are for reviewing a single step.")
    if body.action == "scene" and not any(
        s["id"] == body.sceneId for s in body.project["scenes"]
    ):
        raise HTTPException(422, "Select a scene in the current story.")
    if body.action == "narrate" and not body.project["plan"]["kokoroVoice"]:
        raise HTTPException(422, "Select a Kokoro voice before generating dialogue.")
    if at and at <= datetime.now(timezone.utc):
        raise HTTPException(422, "Choose a future date and time.")
    if body.repeat != "once" and at is None:
        raise HTTPException(422, "Repeating runs require at")
    run_id = uuid.uuid4().hex[:16]
    run = {
        "id": run_id,
        "projectId": pid,
        "status": "scheduled" if at and at > datetime.now(timezone.utc) else "queued",
        "action": body.action,
        "created": _now(),
        "at": body.at,
        "repeat": body.repeat,
        "steps": [],
        "candidate": None,
        "request": body.model_dump(),
        "library": casting.freeze(body.project),
        "error": "",
        "jobId": "",
    }
    with _lock:
        _save(run)
        if run["status"] == "queued":
            _claimed.add(run_id)
    if run["status"] == "queued":
        threading.Thread(target=_execute_claimed, args=(run, body), daemon=True).start()
    return {"id": run_id}


@router.get("/{pid}/chats")
def chat_history(pid: str):
    from collections import deque
    from .main import SAFE

    if not SAFE.fullmatch(pid) or not store.get_project(pid):
        raise HTTPException(404, "Story not found")
    path = store.chat_directory() / f"{pid}.jsonl"
    if not path.is_file():
        return []
    with path.open(encoding="utf-8") as stream:
        messages = []
        for line in deque(stream, maxlen=100):
            try:
                messages.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    return messages


@router.get("/{pid}/runs")
def list_runs(pid: str):
    out = []
    for p in store.chat_directory().glob("*.json"):
        try:
            r = json.loads(p.read_text("utf-8"))
            if r.get("projectId") == pid:
                item = {
                    k: r.get(k)
                    for k in (
                        "id",
                        "status",
                        "action",
                        "created",
                        "at",
                        "repeat",
                        "error",
                        "jobId",
                        "steps",
                        "candidate",
                    )
                }
                request = r.get("request") or {}
                item.update(
                    sceneId=request.get("sceneId", ""),
                    instructions=request.get("instructions", ""),
                    parentId=request.get("parentId", ""),
                )
                out.append(item)
        except Exception:
            continue
    return sorted(out, key=lambda r: r.get("created", ""), reverse=True)


@router.post("/{pid}/runs/{rid}/cancel")
def cancel_run(pid: str, rid: str):
    with _lock:
        run = _load(rid)
        if not run or run.get("projectId") != pid:
            raise HTTPException(404, "Run not found")
        if run.get("status") in ("scheduled", "queued", "running"):
            run["status"] = "cancelled"
            run["updated"] = _now()
            _save(run)
            job_id = run.get("jobId")
        else:
            job_id = ""
    if job_id:
        from . import main

        main.cancel(job_id)
    return {"id": rid, "status": run["status"]}


def start_scheduler():
    """Start the local persisted scheduler once from FastAPI startup."""
    global _scheduler_started
    with _lock:
        if _scheduler_started:
            return
        _scheduler_started = True
        # A running worker cannot survive a process restart. Mark its record
        # interrupted; queued and scheduled records remain recoverable below.
        for p in store.chat_directory().glob("*.json"):
            try:
                run = json.loads(p.read_text("utf-8"))
            except Exception:
                continue
            if run.get("status") == "running":
                run["status"] = "failed"
                run["error"] = "Interrupted when MotionStudio restarted."
                run["updated"] = _now()
                _save(run)

    def loop():
        while True:
            now = datetime.now(timezone.utc)
            for p in store.chat_directory().glob("*.json"):
                try:
                    run = json.loads(p.read_text("utf-8"))
                except Exception:
                    continue
                try:
                    at = _parse_at(run.get("at")) if run.get("at") else None
                except HTTPException:
                    continue
                due = run.get("status") == "scheduled" and at and at <= now
                recover = run.get("status") == "queued"
                if not due and not recover:
                    continue
                with _lock:
                    fresh = _load(run["id"])
                    if not fresh or fresh.get("id") in _claimed:
                        continue
                    if fresh.get("status") == "scheduled":
                        fresh["status"] = "queued"
                        _save(fresh)
                    if fresh.get("status") != "queued":
                        continue
                    _claimed.add(fresh["id"])
                body = RunIn(**fresh["request"])
                threading.Thread(
                    target=_execute_claimed, args=(fresh, body), daemon=True
                ).start()
                if due and body.repeat != "once":
                    next_at = at + timedelta(days=1 if body.repeat == "daily" else 7)
                    delta = timedelta(days=1 if body.repeat == "daily" else 7)
                    while next_at <= now:
                        next_at += delta
                    next_body = body.model_copy(
                        update={"at": next_at.isoformat(), "parentId": run["id"]}
                    )
                    next_run = {
                        "id": uuid.uuid4().hex[:16],
                        "projectId": run["projectId"],
                        "status": "scheduled",
                        "action": body.action,
                        "created": _now(),
                        "at": next_at.isoformat(),
                        "repeat": body.repeat,
                        "steps": [],
                        "candidate": None,
                        "request": next_body.model_dump(),
                        "library": fresh.get("library"),
                        "error": "",
                        "jobId": "",
                    }
                    _save(next_run)
            threading.Event().wait(10)

    threading.Thread(
        target=loop, daemon=True, name="motionstudio-planning-scheduler"
    ).start()


def _execute_claimed(run: dict, body: RunIn):
    token = casting.snapshot.set(run.get("library"))
    try:
        _execute(run, body)
    finally:
        casting.snapshot.reset(token)
        with _lock:
            _claimed.discard(run["id"])
