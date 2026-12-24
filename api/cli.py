"""Command line client for the local MotionStudio HTTP API.

Phase 4 generation commands (ai, element, generate, new-project, wizard,
fullflow, preview-link) live in `api/cli_ext.py` and register themselves
here, so this file keeps the classic project/asset/render commands.
"""

from __future__ import annotations

import argparse
import difflib
import json
import sys
import time
from pathlib import Path

import httpx

DEFAULT_URL = "http://127.0.0.1:8877"


def _json_file(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8-sig"))
    except Exception as e:
        raise ValueError(f"Cannot read JSON file {path}: {e}")


def _dump(value):
    return json.dumps(value, ensure_ascii=False, indent=2)


def _request(method, path, *, base=DEFAULT_URL, **kwargs):
    try:
        with httpx.Client(base_url=base.rstrip("/"), timeout=60) as c:
            r = c.request(method, path, **kwargs)
    except httpx.HTTPError as e:
        raise RuntimeError(f"Cannot reach MotionStudio at {base}: {e}")
    if r.is_error:
        try:
            detail = r.json().get("detail", r.text)
        except Exception:
            detail = r.text
        raise RuntimeError(f"{method} {path} failed ({r.status_code}): {detail}")
    return r


def _project(ref, base):
    p = Path(ref)
    if p.is_file():
        return _json_file(p)
    items = _request("GET", "/api/projects", base=base).json()
    for project in items:
        if project.get("id") == ref:
            return project
    raise ValueError(f"Project {ref!r} was not found as a file or saved project ID.")


def _write_response(r, path):
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(r.content)
    print(target.resolve())


def _canonical(v):
    return json.dumps(v, ensure_ascii=False, sort_keys=True, indent=2).splitlines()


def _scope_patch(before, after, scope, scene_id="", layer_id=""):
    if not isinstance(after, dict):
        raise ValueError("Patch file must contain a complete Project object.")
    if before.get("id") != after.get("id"):
        raise ValueError("A patch cannot change project id.")
    if scope == "project":
        return after
    candidate = json.loads(json.dumps(before))
    if scope == "scene":
        old = next((x for x in before["scenes"] if x["id"] == scene_id), None)
        new = next((x for x in after.get("scenes", []) if x["id"] == scene_id), None)
        if old is None or new is None:
            raise ValueError(f"Scene {scene_id!r} must exist in both projects.")
        # Keep the before project shell; only replace the selected scene.
        candidate["scenes"] = [
            new if x["id"] == scene_id else x for x in candidate["scenes"]
        ]
    else:
        if not scene_id or not layer_id:
            raise ValueError("Layer scope requires --scene-id and --layer-id.")
        old_scene = next((x for x in before["scenes"] if x["id"] == scene_id), None)
        new_scene = next(
            (x for x in after.get("scenes", []) if x["id"] == scene_id), None
        )
        if old_scene is None or new_scene is None:
            raise ValueError("The target scene must exist in both projects.")
        new_layer = next(
            (x for x in new_scene.get("layers", []) if x["id"] == layer_id), None
        )
        if new_layer is None:
            raise ValueError(f"Layer {layer_id!r} must exist in the patch project.")
        target_scene = next(x for x in candidate["scenes"] if x["id"] == scene_id)
        if not any(x["id"] == layer_id for x in target_scene["layers"]):
            raise ValueError(f"Layer {layer_id!r} not found in saved project.")
        target_scene["layers"] = [
            new_layer if x["id"] == layer_id else x for x in target_scene["layers"]
        ]
    return candidate


def _wait_job(jid, base, interval):
    while True:
        job = _request("GET", "/api/jobs", base=base).json()
        j = next((x for x in job if x["id"] == jid), None)
        if j is None:
            raise RuntimeError(f"Job {jid} disappeared from the queue.")
        print(
            f"{j['status']} {j.get('progress', 0)}% {j.get('message', '')}", flush=True
        )
        if j["status"] in ("done", "failed", "cancelled"):
            if j["status"] != "done":
                raise RuntimeError(j.get("message") or f"Render {j['status']}.")
            return j
        time.sleep(interval)


def _job(args, preview=False):
    project = _project(args.project, args.url)
    scene = args.scene if args.scene else ""
    job = _request(
        "POST", "/api/jobs", base=args.url, json={"project": project, "scene": scene}
    ).json()
    print(f"Job {job['id']} queued")
    if args.wait or args.output:
        done = _wait_job(job["id"], args.url, args.poll)
        if args.output:
            filename = "final.mp4" if preview else args.file
            _write_response(
                _request(
                    "GET", f"/api/jobs/{job['id']}/files/{filename}", base=args.url
                ),
                args.output,
            )
        else:
            print(_dump(done))
    else:
        print(_dump(job))


def build_parser():
    p = argparse.ArgumentParser(
        prog="motionstudio", description="MotionStudio local API client"
    )
    p.add_argument(
        "--url", default=DEFAULT_URL, help=f"API base URL (default: {DEFAULT_URL})"
    )
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("serve", help="Run the local web app and API")
    sub.add_parser("health", help="Check API, FFmpeg, and installed voices")
    sub.add_parser("legacy", help="List converted legacy project briefs")
    sub.add_parser("list", help="List saved projects")
    g = sub.add_parser("get", help="Get a saved project")
    g.add_argument("id")
    c = sub.add_parser("create", help="Create a project from JSON")
    c.add_argument("file")
    u = sub.add_parser("update", help="Replace a saved project from JSON")
    u.add_argument("file")
    v = sub.add_parser("validate", help="Validate project JSON through the API")
    v.add_argument("file")
    s = sub.add_parser("schema", help="Print or save the project JSON Schema")
    s.add_argument("--output")
    a = sub.add_parser("assets", help="List assets")
    a.add_argument(
        "action", choices=["list", "upload", "update"], nargs="?", default="list"
    )
    a.add_argument("file", nargs="?")
    pr = sub.add_parser("prompt", help="Build an AI prompt for a project scope")
    pr.add_argument("project")
    pr.add_argument("--scope", default="project")
    pr.add_argument("--instructions", required=True)
    pr.add_argument("--context", help="JSON file with additional context")
    pt = sub.add_parser("patch", help="Preview/apply a scoped full-project JSON patch")
    pt.add_argument("id")
    pt.add_argument("file")
    pt.add_argument("--scope", choices=["project", "scene", "layer"], default="project")
    pt.add_argument("--scene-id", default="")
    pt.add_argument("--layer-id", default="")
    pt.add_argument("--apply", action="store_true")
    pt.add_argument("--name", default="CLI patch")
    r = sub.add_parser("render", help="Queue a full-project or selected-scene render")
    r.add_argument("project")
    r.add_argument("--scene", default="")
    r.add_argument("--wait", action="store_true")
    r.add_argument("--output")
    r.add_argument("--file", default="final.mp4")
    r.add_argument("--poll", type=float, default=2)
    pv = sub.add_parser("preview", help="Render and download a selected scene")
    pv.add_argument("project")
    pv.add_argument("scene")
    pv.add_argument("--output", required=True)
    pv.add_argument("--poll", type=float, default=2)
    st = sub.add_parser("status", help="Show render job status")
    st.add_argument("id")
    ca = sub.add_parser("cancel", help="Cancel a render job")
    ca.add_argument("id")
    ex = sub.add_parser("export", help="Download a project ZIP bundle")
    ex.add_argument("id")
    ex.add_argument("--output", required=True)
    im = sub.add_parser("import-bundle", help="Import a project ZIP bundle")
    im.add_argument("file")
    from . import cli_ext  # Phase 4: generation commands (lazy: avoids a cycle)
    cli_ext.register(sub)
    return p


def main(argv=None):
    args = build_parser().parse_args(argv)
    try:
        if args.cmd == "serve":
            import uvicorn

            uvicorn.run("api.main:app", host="127.0.0.1", port=8877)
            return 0
        if args.cmd == "health":
            result = _request("GET", "/api/health", base=args.url).json()
        elif args.cmd == "legacy":
            result = _request("GET", "/api/legacy", base=args.url).json()
        elif args.cmd == "list":
            result = _request("GET", "/api/projects", base=args.url).json()
        elif args.cmd == "get":
            result = next(
                (
                    x
                    for x in _request("GET", "/api/projects", base=args.url).json()
                    if x["id"] == args.id
                ),
                None,
            )
            if result is None:
                raise ValueError(f"Project {args.id!r} not found.")
        elif args.cmd in ("create", "update"):
            value = _json_file(args.file)
            method = "POST" if args.cmd == "create" else "PUT"
            path = (
                "/api/projects"
                if args.cmd == "create"
                else "/api/projects/" + value["id"]
            )
            result = _request(method, path, base=args.url, json=value).json()
        elif args.cmd == "validate":
            result = _request(
                "POST", "/api/validate", base=args.url, json=_json_file(args.file)
            ).json()
        elif args.cmd == "schema":
            result = _request("GET", "/api/schema", base=args.url).json()
            if args.output:
                Path(args.output).write_text(_dump(result) + "\n", encoding="utf-8")
                print(Path(args.output).resolve())
                return 0
        elif args.cmd == "assets":
            if args.action == "upload":
                if not args.file:
                    raise ValueError("assets upload requires a file path.")
                path = Path(args.file)
                result = _request(
                    "POST",
                    "/api/assets",
                    base=args.url,
                    files={"file": (path.name, path.read_bytes())},
                ).json()
            elif args.action == "update":
                if not args.file:
                    raise ValueError("assets update requires a metadata JSON file.")
                result = _request(
                    "PUT", "/api/assets", base=args.url, json=_json_file(args.file)
                ).json()
            else:
                result = _request("GET", "/api/assets", base=args.url).json()
        elif args.cmd == "prompt":
            project = _project(args.project, args.url)
            context = (
                _json_file(args.context)
                if args.context
                else {
                    "selection": next(
                        (s for s in project["scenes"] if s["id"] == args.scope), project
                    )
                }
            )
            result = _request(
                "POST",
                "/api/prompt",
                base=args.url,
                json={
                    "project": project,
                    "scope": args.scope,
                    "instructions": args.instructions,
                    "context": context,
                },
            ).json()
        elif args.cmd == "patch":
            before = next(
                (
                    x
                    for x in _request("GET", "/api/projects", base=args.url).json()
                    if x["id"] == args.id
                ),
                None,
            )
            if not before:
                raise ValueError(f"Project {args.id!r} not found.")
            after = _scope_patch(
                before, _json_file(args.file), args.scope, args.scene_id, args.layer_id
            )
            _request("POST", "/api/validate", base=args.url, json=after)
            diff = "\n".join(
                difflib.unified_diff(
                    _canonical(before),
                    _canonical(after),
                    fromfile="before",
                    tofile="after",
                    lineterm="",
                )
            )
            print(diff or "No changes.")
            if args.apply:
                snap = _request(
                    "POST",
                    f"/api/projects/{args.id}/versions",
                    base=args.url,
                    json={"name": args.name},
                ).json()
                result = _request(
                    "PUT", f"/api/projects/{args.id}", base=args.url, json=after
                ).json()
                print(f"Snapshot saved: {snap['id']} ({snap['name']})")
            else:
                print(
                    "Dry run only. Re-run with --apply to save a snapshot and apply this patch."
                )
            return 0
        elif args.cmd == "render":
            _job(args)
            return 0
        elif args.cmd == "preview":
            args.wait = True
            args.file = "final.mp4"
            _job(args, preview=True)
            return 0
        elif args.cmd == "status":
            result = next(
                (
                    j
                    for j in _request("GET", "/api/jobs", base=args.url).json()
                    if j["id"] == args.id
                ),
                None,
            )
            if result is None:
                raise ValueError(f"Job {args.id!r} not found.")
        elif args.cmd == "cancel":
            result = _request(
                "POST", f"/api/jobs/{args.id}/cancel", base=args.url
            ).json()
        elif args.cmd == "export":
            _write_response(
                _request("GET", f"/api/projects/{args.id}/bundle", base=args.url),
                args.output,
            )
            return 0
        elif args.cmd == "import-bundle":
            path = Path(args.file)
            result = _request(
                "POST",
                "/api/bundle",
                base=args.url,
                files={"file": (path.name, path.read_bytes())},
            ).json()
        elif args.cmd in ("ai", "element", "generate", "new-project", "wizard",
                          "fullflow", "preview-link", "plan"):
            from . import cli_ext
            return cli_ext.handle(args, args.url)
        else:
            raise ValueError(f"Unknown command {args.cmd}")
        print(_dump(result))
        return 0
    except (ValueError, RuntimeError, KeyError, httpx.HTTPError) as e:
        print(f"motionstudio: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
