"""Generation CLI commands (studio-prompt.md section 12, Phase 4).

Extends `python -m api.cli` with the Phase 4 surface, kept in its own module
so the commands stay maintainable and reusable:

- `ai` group — AI status / raw generation (providers from Phase 3; external
  tools join in Phase 5 through the same pipeline).
- `element` group — library element CRUD, prompts, versions, preview links.
- `generate` — AI generation for any stage with validate → diff → apply.
- `new-project`, `wizard`, `fullflow` — whole-project flows to final video,
  one-go (all inputs provided) or step-by-step interactive.
- `preview-link` — standalone preview URLs (REQ CLI-2: CLI outputs report
  generated locations, names, and preview links).

Every command talks to the HTTP API only (REQ CLI-4: never touches SQLite
directly) and reuses the same project model as the UI.
"""
from __future__ import annotations

import argparse
import difflib
import json
import sys
import time
from pathlib import Path

from .cli import _dump, _json_file, _request, _wait_job

# Stage ids (api/generation.py) mirrored for CLI help text.
STAGES = ["character", "scene", "animation", "effect", "style", "palette",
          "sound", "dialogue", "video", "patch"]
KINDS = ["style", "palette", "character", "scene", "animation", "effect",
         "sound", "dialogue", "snippet"]
STAGE_FOR_KIND = {
    "style": "style", "palette": "palette", "character": "character",
    "scene": "scene", "animation": "animation", "effect": "effect",
    "sound": "sound", "dialogue": "dialogue", "snippet": "scene",
}


# ---------------------------------------------------------------- helpers


def _url(base: str, path: str) -> str:
    return base.rstrip("/") + path


def _preview_link(base: str, *parts: str) -> str:
    return _url(base, "/preview/" + "/".join(str(p) for p in parts))


def _extract_code(text: str) -> str:
    """One fenced python block, or the raw text (mirrors api/generation.py)."""
    blocks = []
    marker = "```"
    lines = text.splitlines()
    inside, buf = False, []
    for line in lines:
        if not inside and line.strip().startswith(marker):
            inside = True
            continue
        if inside and line.strip() == marker:
            blocks.append("\n".join(buf))
            buf, inside = [], False
            continue
        if inside:
            buf.append(line)
    if inside and buf:
        blocks.append("\n".join(buf))
    body = max(blocks, key=len) if blocks else text
    return body.strip()


def _extract_json(text: str):
    import re
    for pattern in (r"```(?:json)?\s*\n(.*?)```", r"(\{.*\}|\[.*\])"):
        for m in re.findall(pattern, text, re.S):
            try:
                return json.loads(m)
            except Exception:
                continue
    try:
        return json.loads(text)
    except Exception:
        return None


def _queue_render(base: str, project_id: str) -> dict:
    """Queue a render for a saved project id (jobs API wants the full doc)."""
    project = _request("GET", f"/api/projects/{project_id}", base=base).json()
    return _request("POST", "/api/jobs", base=base,
                    json={"project": project, "scene": ""}).json()


def _poll_job(base: str, job_id: str, poll: float = 2.0):
    """Poll the job list until the render finishes (mirrors cli._wait_job)."""
    return _wait_job(job_id, base, poll)


def _ai_generate(base: str, *, stage: str, prompt: str, instructions: str = "",
                 provider: str = "", tool: str = "", model: str = "", project_id: str = "") -> dict:
    body = {"stage": stage, "prompt": prompt, "context":{"projectId":project_id}}
    if instructions:
        body["instructions"] = instructions
    if provider:
        body["providerId"] = provider
    if tool:
        body["toolId"] = tool
    if model:
        body["model"] = model
    return _request("POST", "/api/ai/generate", base=base, json=body).json()


def _validate_code(base: str, code: str, kind: str) -> None:
    times = [0, 1, 2, 3, 4, 5]
    r = _request("POST", "/api/elements/preview", base=base,
                 json={"code": code, "kind": kind, "duration": 6, "times": times})
    r.json()


def _code_diff(old: str, new: str, name: str) -> str:
    return "\n".join(difflib.unified_diff(
        old.splitlines(), new.splitlines(),
        fromfile=f"{name} (before)", tofile=f"{name} (after)", lineterm=""))


# ---------------------------------------------------------------- subcommand registration


def register(sub: argparse._SubParsersAction) -> None:
    """Register all Phase 4 subcommands on the shared parser."""
    ai = sub.add_parser("ai", help="AI providers, models, and generation")
    ai_sub = ai.add_subparsers(dest="ai_cmd", required=True)
    ai_sub.add_parser("status", help="Providers (keys masked), stage defaults, tools")
    g = ai_sub.add_parser("generate", help="Run one raw generation for a stage")
    g.add_argument("--stage", required=True, choices=STAGES)
    g.add_argument("--prompt", default="", help="Prompt text (or use --prompt-file)")
    g.add_argument("--prompt-file", default="", help="File with the full prompt")
    g.add_argument("--instructions", default="")
    g.add_argument("--provider", default="", help="Provider id override")
    g.add_argument("--tool", default="", help="External tool id override (Phase 5)")
    g.add_argument("--model", default="")
    g.add_argument("--output", default="", help="Save the reply to a file")

    el = sub.add_parser("element", help="Library elements: list, create, revise, versions")
    el_sub = el.add_subparsers(dest="element_cmd", required=True)
    lst = el_sub.add_parser("list", help="List library elements")
    lst.add_argument("--kind", default="", choices=[""] + KINDS)
    lst.add_argument("--origin", default="", help="Filter: builtin | user")
    new = el_sub.add_parser("new", help="Create a library element")
    new.add_argument("--kind", required=True, choices=KINDS)
    new.add_argument("--name", required=True)
    new.add_argument("--code-file", default="", help="Python/JSON code file")
    new.add_argument("--code-text", default="")
    new.add_argument("--data", default="", help="JSON file with element data")
    new.add_argument("--tags", default="")
    new.add_argument("--description", default="")
    get = el_sub.add_parser("get", help="Print one element with its versions")
    get.add_argument("id")
    code = el_sub.add_parser("code", help="Replace element code (creates a version)")
    code.add_argument("id")
    code.add_argument("--file", required=True)
    pr = el_sub.add_parser("prompt", help="Print the stored generation prompt")
    pr.add_argument("id")
    vs = el_sub.add_parser("versions", help="List element versions")
    vs.add_argument("id")
    rs = el_sub.add_parser("restore", help="Restore an element version")
    rs.add_argument("id")
    rs.add_argument("--version", required=True)
    pv = el_sub.add_parser("preview", help="Print the standalone preview link")
    pv.add_argument("id")

    gen = sub.add_parser("generate", help="AI-generate any stage with validate → diff → apply")
    gen.add_argument("--element", default="", help="Library element id to revise")
    gen.add_argument("--project", default="", help="Saved project id")
    gen.add_argument("--scene-id", default="", help="Scene inside --project")
    gen.add_argument("--stage", default="", choices=STAGES + [""],
                     help="Raw generation stage when no target is given")
    gen.add_argument("--instructions", default="")
    gen.add_argument("--provider", default="")
    gen.add_argument("--tool", default="", help="External tool id override (Phase 5)")
    gen.add_argument("--model", default="")
    gen.add_argument("--apply", action="store_true", help="Apply the result (otherwise dry run)")

    np = sub.add_parser("new-project", help="Create a blank project")
    np.add_argument("name")
    np.add_argument("--width", type=int, default=1920)
    np.add_argument("--height", type=int, default=1080)
    np.add_argument("--fps", type=int, default=30)
    np.add_argument("--scenes", type=int, default=1, help="Number of starter scenes")
    np.add_argument("--duration", type=float, default=5.0, help="Scene duration")

    wz = sub.add_parser("wizard", help="Step-by-step interactive project flow")
    wz.add_argument("--render", action="store_true", help="Render after generation")

    ff = sub.add_parser("fullflow", help="Full project flow to final video in one go")
    ff.add_argument("spec", help="JSON spec file (see docs in API.md)")
    ff.add_argument("--render", action="store_true", help="Render the final video (default: from spec)")
    ff.add_argument("--wait", action="store_true")
    ff.add_argument("--poll", type=float, default=2)

    pl = sub.add_parser("preview-link", help="Print a standalone preview URL")
    pl.add_argument("--element", default="")
    pl.add_argument("--project", default="")
    pl.add_argument("--scene", default="")

    plan = sub.add_parser("plan", help="Preview or run a project script/storyboard/scene workflow")
    plan.add_argument("project", help="Saved project id")
    plan.add_argument("operation", choices=["prompt", "run", "list", "cancel", "chats"])
    plan.add_argument("--reply", help="Review a script or JSON step from a UTF-8 file")
    plan.add_argument("--run-id", default="", help="Run id for cancel")
    plan.add_argument("--action", choices=["script", "storyboard", "scene", "auto", "narrate", "render"], default="auto")
    plan.add_argument("--scene-id", default="")
    plan.add_argument("--instructions", default="")
    plan.add_argument("--provider", default="")
    plan.add_argument("--tool", default="")
    plan.add_argument("--model", default="")
    plan.add_argument("--render", action="store_true")
    plan.add_argument("--at", default="", help="Timezone-qualified ISO time, e.g. 2026-12-25T09:00:00Z")
    plan.add_argument("--repeat", choices=["once", "daily", "weekly"], default="once")
    plan.add_argument("--candidate", default="", help="Write completed candidate project JSON to this path")


# ---------------------------------------------------------------- handlers


def handle(args: argparse.Namespace, base: str) -> int:
    cmd = args.cmd
    if cmd == "ai":
        return _cmd_ai(args, base)
    if cmd == "element":
        return _cmd_element(args, base)
    if cmd == "generate":
        return _cmd_generate(args, base)
    if cmd == "new-project":
        return _cmd_new_project(args, base)
    if cmd == "wizard":
        return _cmd_wizard(args, base)
    if cmd == "fullflow":
        return _cmd_fullflow(args, base)
    if cmd == "preview-link":
        return _cmd_preview_link(args, base)
    if cmd == "plan":
        return _cmd_plan(args, base)
    return 1


def _cmd_plan(args, base) -> int:
    root = f"/api/planning/{args.project}"
    if args.operation in ("list","chats"):
        rows = _request("GET", root + ("/runs" if args.operation=="list" else "/chats"), base=base).json()
        print(_dump(rows))
        return 0
    if args.operation == "cancel":
        if not args.run_id:
            raise ValueError("plan cancel requires --run-id")
        result = _request("POST", f"{root}/runs/{args.run_id}/cancel", base=base).json()
        print(_dump(result))
        return 0
    project = _request("GET", f"/api/projects/{args.project}", base=base).json()
    body = {"project": project, "action": args.action, "sceneId": args.scene_id,
            "instructions": args.instructions, "providerId": args.provider,
            "toolId": args.tool, "model": args.model, "render": args.render,
            "at": args.at or None, "repeat": args.repeat}
    if args.operation == "prompt":
        result = _request("POST", root + "/prompt", base=base, json=body).json()
        print(result.get("prompt", ""))
        return 0
    if args.reply:
        try:
            body["pastedReply"] = Path(args.reply).read_text("utf-8-sig")
        except OSError as exc:
            raise ValueError(str(exc)) from exc
        if not body["pastedReply"].strip():
            raise ValueError("Choose a nonempty reply file.")
    result = _request("POST", root + "/run", base=base, json=body).json()
    print(f"Run {result['id']} queued. Use `plan {args.project} list` to inspect it.")
    if args.candidate:
        import time
        for _ in range(3600):
            rows = _request("GET", root + "/runs", base=base).json()
            current = next((r for r in rows if r["id"] == result["id"]), None)
            if current and current["status"] in ("done", "failed", "cancelled"):
                if current["status"] != "done":
                    raise RuntimeError(current.get("error") or current["status"])
                if current.get("candidate"):
                    Path(args.candidate).write_text(_dump(current["candidate"]), encoding="utf-8")
                    print(f"Candidate: {Path(args.candidate).resolve()}")
                elif current.get("error"):
                    raise RuntimeError(current["error"])
                break
            time.sleep(1)
        else:
            raise RuntimeError("Timed out waiting for planning run")
    return 0


def _cmd_ai(args, base) -> int:
    if args.ai_cmd == "status":
        cfg = _request("GET", "/api/ai/config", base=base).json()
        providers = cfg.get("providers", [])
        tools = cfg.get("tools", [])
        if not providers and not tools:
            print("No AI providers or external tools configured. `ai generate` needs")
            print("one; add it in the app (Project settings → AI providers or External")
            print("AI tools) or via the API.")
            return 0
        if providers:
            print("Providers:")
            for p in providers:
                key = p.get("apiKey", "")
                print(f"  {p['id']}  {p['name']} ({p['kind']}) {p['baseUrl']}"
                      f"  key {key or 'none'}  models {p.get('models', 0)}"
                      f"  {'enabled' if p.get('enabled', True) else 'disabled'}")
        if tools:
            print("External tools:")
            for t in tools:
                print(f"  {t['id']}  {t['name']} ({t['kind']}) {t.get('path', '')}"
                      f"  models {t.get('models', 0)}"
                      f"  {'enabled' if t.get('enabled', True) else 'disabled'}")
        print("Stage defaults:")
        for s in cfg.get("stages", []):
            d = s.get("default")
            target = (d.get("providerId") or d.get("toolId") or "") if d else ""
            print(f"  {s['id']:12} " + (f"{target} · {d.get('model', '')}" if d else "—"))
        g = cfg.get("default")
        gd = (g.get("providerId") or g.get("toolId") or "") if g else ""
        print("Global default: " + (f"{gd} · {g['model']}" if g else "—"))
        return 0

    if args.ai_cmd == "generate":
        prompt = args.prompt or (Path(args.prompt_file).read_text("utf8") if args.prompt_file else "")
        if not prompt:
            raise ValueError("Provide --prompt or --prompt-file.")
        out = _ai_generate(base, stage=args.stage, prompt=prompt,
                           instructions=args.instructions, provider=args.provider,
                           tool=getattr(args, "tool", ""), model=args.model)
        text = out.get("text", "")
        if args.output:
            Path(args.output).write_text(text, "utf-8")
            print(Path(args.output).resolve())
        else:
            print(text)
        print(
            f"[{out.get('provider') or out.get('tool') or out.get('backend')} · "
            f"{out.get('model')} · {out.get('elapsed_ms', 0)} ms · stage {args.stage}]",
            file=sys.stderr,
        )
        return 0
    return 1


def _cmd_element(args, base) -> int:
    sub = args.element_cmd
    if sub == "list":
        q = f"?kind={args.kind}" if args.kind else ""
        rows = _request("GET", "/api/elements" + q, base=base).json()
        if args.origin:
            rows = [r for r in rows if r.get("origin") == args.origin]
        for r in rows:
            print(f"{r['id']:<12} {r['kind']:<10} {r['name'][:40]:<42} "
                  f"{r.get('origin', ''):<8} {len(r.get('code', '')) or 0} B code")
        print(f"{len(rows)} elements · preview: {_preview_link(base, 'element', '<id>')}")
        return 0
    if sub == "new":
        code = (Path(args.code_file).read_text("utf-8") if args.code_file
                else args.code_text)
        data = _json_file(args.data) if args.data else {}
        doc = _request("POST", "/api/elements", base=base, json={
            "kind": args.kind, "name": args.name, "code": code,
            "data": data, "tags": [t.strip() for t in args.tags.split(",") if t.strip()],
            "description": args.description,
        }).json()
        print(f"Created element {doc['id']} ({doc['kind']}) · {doc['name']}")
        print(f"Preview: {_preview_link(base, 'element', doc['id'])}")
        return 0
    if sub == "get":
        doc = _request("GET", f"/api/elements/{args.id}", base=base).json()
        print(_dump(doc))
        return 0
    if sub == "code":
        code = Path(args.file).read_text("utf-8")
        doc = _request("PUT", f"/api/elements/{args.id}", base=base,
                       json={"code": code}).json()
        print(f"Updated element {doc['id']} · {doc['name']} (new version "
              f"v{doc.get('version', '?')})")
        print(f"Preview: {_preview_link(base, 'element', doc['id'])}")
        return 0
    if sub == "prompt":
        doc = _request("GET", f"/api/elements/{args.id}", base=base).json()
        print(doc["element"]["prompt"])
        return 0
    if sub == "versions":
        doc = _request("GET", f"/api/elements/{args.id}", base=base).json()
        for v in doc.get("versions", []):
            print(f"{v.get('id')}  v{v.get('version', '?')}  {v.get('name', '')}  "
                  f"{v.get('created', '')}")
        return 0
    if sub == "restore":
        _request("POST", f"/api/elements/{args.id}/versions/{args.version}/restore",
                  base=base, json={}).json()
        print(f"Restored {args.id} to {args.version}")
        print(f"Preview: {_preview_link(base, 'element', args.id)}")
        return 0
    if sub == "preview":
        r = _request("GET", f"/api/preview/element/{args.id}", base=base)
        r.json()
        print(_preview_link(base, "element", args.id))
        return 0
    return 1


def _cmd_generate(args, base) -> int:
    if args.element:
        doc = _request("GET", f"/api/elements/{args.element}", base=base).json()["element"]
        kind = doc["kind"]
        stage = STAGE_FOR_KIND.get(kind, "scene")
        prompt_r = _request("POST", "/api/prompts/element", base=base, json={
            "kind": kind, "action": "revise", "elementId": doc["id"],
            "instructions": args.instructions or "Improve the motion, polish, and idle life.",
            "data": doc.get("data", {}), "code": doc.get("code", ""),
            "context": {"element": doc["name"]},
        }).json()
        out = _ai_generate(base, stage=stage, prompt=prompt_r["prompt"],
                           instructions=args.instructions, provider=args.provider,
                           tool=getattr(args, "tool", ""), model=args.model)
        new_code = _extract_code(out.get("text", ""))
        old_code = doc.get("code", "")
        print(_code_diff(old_code, new_code, f"element {doc['name']}"))
        print(f"[{out.get('provider') or out.get('tool') or '-'} · model {out.get('model') or '-'}]")
        code_kind = {"animation": "motion", "sound": "audio"}.get(kind, kind)
        _validate_code(base, new_code, code_kind)  # raises on invalid code
        if args.apply:
            upd = _request("PUT", f"/api/elements/{args.element}", base=base,
                           json={"code": new_code}).json()
            print(f"APPLIED to element {upd['id']} (version v{upd.get('version', '?')})")
            print(f"Preview: {_preview_link(base, 'element', upd['id'])}")
        else:
            print("DRY RUN — pass --apply to save this as a new element version.")
        return 0

    if args.project:
        if not args.scene_id:
            raise ValueError("--scene-id is required with --project.")
        project = _request("GET", f"/api/projects/{args.project}", base=base).json()
        scene = next((s for s in project["scenes"] if s["id"] == args.scene_id), None)
        if scene is None:
            raise ValueError(f"Scene {args.scene_id!r} not found.")
        prompt_r = _request("POST", "/api/prompt", base=base, json={
            "project": project, "scope": "Scene · " + scene["name"],
            "instructions": args.instructions or
            "Write the complete scene program: composition, motion, timing.",
            "context": {"Scene": scene, "Format": project},
        }).json()
        out = _ai_generate(base, stage="scene", prompt=prompt_r["prompt"], project_id=project["id"],
                           instructions=args.instructions, provider=args.provider,
                           tool=getattr(args, "tool", ""), model=args.model)
        new_code = _extract_code(out.get("text", ""))
        old_code = scene.get("code", "")
        print(_code_diff(old_code, new_code, f"scene {scene['name']}"))
        print(f"[{out.get('provider') or out.get('tool') or '-'} · model {out.get('model') or '-'}]")
        _validate_code(base, new_code, "draw")
        if args.apply:
            scene["code"] = new_code
            _request("POST", f"/api/projects/{project['id']}/versions", base=base,
                     json={"name": "CLI scene generation"}).json()
            _request("PUT", f"/api/projects/{project['id']}", base=base,
                     json=project).json()
            print(f"APPLIED scene code to {scene['name']}")
            print(f"Preview: {_preview_link(base, 'scene', project['id'], scene['id'])}")
        else:
            print("DRY RUN — pass --apply to save the scene program.")
        return 0

    # raw stage generation
    if not args.stage:
        raise ValueError("Choose --element, --project --scene-id, or --stage.")
    out = _ai_generate(base, stage=args.stage, prompt="", instructions=args.instructions,
                       provider=args.provider, tool=getattr(args, "tool", ""),
                       model=args.model)
    print(out.get("text", ""))
    print(f"[{out.get('provider') or out.get('tool') or '-'} · model {out.get('model') or '-'} · stage {args.stage}]")
    return 0


def _blank_project(name: str, width: int, height: int, fps: int, n_scenes: int,
                   duration: float) -> dict:
    return {
        "id": name.lower().replace(" ", "_")[:40] or "project",
        "name": name, "width": width, "height": height, "fps": fps,
        "version": 1, "archived": False, "voice": "", "markers": [],
        "tags": [], "captions": True, "speech": True, "mode": "mixed",
        "code": "", "styles": [], "presets": [], "characters": [],
        "templates": [], "audio": [], "scenes": [
            {"id": f"scene{i+1}", "name": f"Scene {i+1}", "duration": duration,
             "background": "#26334A", "style": "", "styles": [], "camera": "Still",
             "transition": "Cut", "prompt": "", "voice": "", "caption": "",
             "code": "", "layers": [], "dialogue": []}
            for i in range(max(1, n_scenes))
        ],
    }


def _cmd_new_project(args, base) -> int:
    doc = _blank_project(args.name, args.width, args.height, args.fps,
                         args.scenes, args.duration)
    created = _request("POST", "/api/projects", base=base, json=doc).json()
    print(f"Created project {created['id']} · {created['name']}")
    print(f"Preview: {_preview_link(base, 'project', created['id'])}")
    return 0


def _cmd_wizard(args, base) -> int:
    def ask(prompt: str, default: str = "") -> str:
        suffix = f" [{default}]" if default else ""
        try:
            v = input(prompt + suffix + ": ").strip()
        except EOFError:
            v = ""
        return v or default

    print("MotionStudio project wizard — step by step. Enter accepts the [default].")
    name = ask("Project name", "CLI Wizard Project")
    fmt = ask("Format (1920x1080 / 1280x720 / 1080x1920)", "1920x1080")
    w, h = (int(x) for x in fmt.lower().split("x"))
    fps = int(ask("Frames per second", "30"))
    n = int(ask("Number of scenes", "2"))
    project = _blank_project(name, w, h, fps, n, float(ask("Scene duration (s)", "6")))

    styles = _request("GET", "/api/elements?kind=style", base=base).json()
    print("\nAvailable art styles (first 10):")
    for s in styles[:10]:
        print(f"  {s['id']:<10} {s['name']}")
    style = ask("Art style id for every scene (empty = none)", "")
    scene_code = ask("Generate scene programs with AI? (y/n)", "n").lower() == "y"
    for i, s in enumerate(project["scenes"], 1):
        s["name"] = ask(f"Scene {i} name", s["name"])
        s["duration"] = float(ask(f"Scene {i} duration (s)", str(s["duration"])))
        if style:
            s["style"] = style
    created = _request("POST", "/api/projects", base=base, json=project).json()
    print(f"\nCreated project {created['id']} · {created['name']}")
    print(f"Project preview: {_preview_link(base, 'project', created['id'])}")
    pid = created["id"]

    if scene_code:
        cfg = _request("GET", "/api/ai/status", base=base).json()
        if not cfg.get("enabled"):
            print("No AI provider configured — skipping generation (prompts are copyable in the app).")
        else:
            for s in created["scenes"]:
                print(f"\nGenerating program for scene {s['name']}…")
                out = _scene_generate(base, created, s)
                if out:
                    print(_code_diff("", out, f"scene {s['name']}")[:1500])
                    ok = ask("Apply this scene program? (y/n)", "y").lower() == "y"
                    if ok:
                        s["code"] = out
                        _request("PUT", f"/api/projects/{pid}", base=base, json=created).json()
                        print(f"Applied. Preview: {_preview_link(base, 'scene', pid, s['id'])}")
    if args.render or ask("\nRender the final video now? (y/n)", "n").lower() == "y":
        job = _queue_render(base, pid)
        print(f"Render job {job['id']} queued.")
        job = _poll_job(base, job["id"])
        print(f"Render {job['status']} · files: {job.get('files', [])}")
        job_id = job["id"]
        print(f"Video: {_url(base, f'/api/jobs/{job_id}/files/final.mp4')}")
    print(f"\nOpen the app at {_url(base, '')} · project preview {_preview_link(base, 'project', pid)}")
    return 0


def _scene_generate(base: str, project: dict, scene: dict) -> str:
    prompt_r = _request("POST", "/api/prompt", base=base, json={
        "project": project, "scope": "Scene · " + scene["name"],
        "instructions": "Write the complete scene program: composition, motion, timing.",
        "context": {"Scene": scene},
    }).json()
    out = _ai_generate(base, stage="scene", prompt=prompt_r["prompt"], project_id=project["id"])
    code = _extract_code(out.get("text", ""))
    if not code:
        print("  (model returned no code)")
        return ""
    try:
        _validate_code(base, code, "draw")
        return code
    except Exception as e:
        print(f"  (validation failed: {e})")
        return ""


def _cmd_fullflow(args, base) -> int:
    spec = _json_file(args.spec)
    name = spec.get("name") or "Full Flow Project"
    project = _blank_project(name, spec.get("width", 1920), spec.get("height", 1080),
                             spec.get("fps", 30), 0, spec.get("duration", 6))
    project["id"] = spec.get("id") or project["id"]
    scenes_spec = spec.get("scenes") or [{"name": f"Scene {i+1}" for i in range(spec.get("scenes", 1))}]
    project["scenes"] = [{
        "id": f"scene{i+1}", "name": s.get("name", f"Scene {i+1}"),
        "duration": float(s.get("duration", 6)), "background": s.get("background", "#26334A"),
        "style": s.get("style", ""), "styles": s.get("styles", []), "camera": "Still",
        "transition": "Cut", "prompt": "", "voice": "", "caption": s.get("caption", ""),
        "code": "", "layers": [], "dialogue": [],
    } for i, s in enumerate(scenes_spec)]
    created = _request("POST", "/api/projects", base=base, json=project).json()
    pid = created["id"]
    print(f"1/3 Created project {pid} · {created['name']}")
    print(f"    Project preview: {_preview_link(base, 'project', pid)}")

    if spec.get("generate", False):
        cfg = _request("GET", "/api/ai/status", base=base).json()
        if not cfg.get("enabled"):
            print("2/3 AI generation skipped — no provider configured (add one in the app).")
        else:
            print("2/3 Generating scene programs…")
            for s, sspec in zip(created["scenes"], scenes_spec):
                out = _scene_generate(base, created, s)
                if out:
                    s["code"] = out
                    _request("POST", f"/api/projects/{pid}/versions", base=base,
                             json={"name": f"CLI generation {s['name']}"}).json()
                    _request("PUT", f"/api/projects/{pid}", base=base, json=created).json()
                    print(f"    Applied program to {s['name']} · "
                          f"{_preview_link(base, 'scene', pid, s['id'])}")
    else:
        print("2/3 Generation skipped (spec.generate is false).")

    if args.render or spec.get("render", False):
        print("3/3 Rendering final video…")
        job = _queue_render(base, pid)
        if args.wait:
            job = _poll_job(base, job["id"], poll=args.poll)
        print(f"    Render {job['status']} · job {job['id']}")
        print(f"    Video: {_url(base, '/api/jobs/' + job['id'] + '/files/final.mp4')}")
        print(f"    Render log: {_url(base, '/api/jobs/' + job['id'] + '/files/render.log')}")
    else:
        print("3/3 Render skipped (use --render or spec.render).")
    print(f"\nDone. Project: {_url(base, '/')} · preview {_preview_link(base, 'project', pid)}")
    return 0


def _cmd_preview_link(args, base) -> int:
    if args.element:
        print(_preview_link(base, "element", args.element))
    if args.project:
        print(_preview_link(base, "project", args.project))
    if args.project and args.scene:
        print(_preview_link(base, "scene", args.project, args.scene))
    if not (args.element or args.project):
        raise ValueError("Use --element ID, --project PID, or --project PID --scene SID.")
    return 0
