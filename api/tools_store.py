"""External coding-agent tool storage (studio-prompt.md section 13, Phase 5).

Installed CLI tools — claude code, codex, opencode, gemini, antigravity, or a
custom command — configured by the user as an alternative to API providers
(REQ EXT-1). Records live in the app-level ``settings`` table next to the AI
providers. Paths are local executables, not secrets: they are returned to the
UI unmasked. Tool runs only ever receive the generation prompt (never API
keys, database contents, or project files) and execute in a throwaway temp
directory (see api/external_tools.py).

Per-tool models (REQ EXT-4) live in a separate key with the same shape as
provider models: {id, starred, source, added}; starred pin first everywhere.
"""
from __future__ import annotations

import secrets
from datetime import datetime, timezone

from . import store

TOOLS_KEY = "external_tools"
TOOL_MODELS_KEY = "external_tools_models"

# Tool kinds and their invocation presets (REQ EXT-1, EXT-2).
#
# promptVia: how the generation prompt reaches the tool.
#   "stdin" — piped on standard input (claude -p, codex exec, opencode run,
#             gemini all read piped stdin; also avoids Windows' ~32k command
#             line limit for long code-contract prompts).
#   "arg"   — passed as the final command line argument (antigravity's -p,
#             custom templates with a {prompt} placeholder).
# modelFlag: flag inserted before the model id when a model is selected.
# listModels: the tool ships a non-interactive "list models" command.
TOOL_KINDS = ["claude", "codex", "opencode", "gemini", "antigravity", "custom"]
TOOL_PRESETS = {
    "claude": {
        "label": "Claude Code",
        "exe": "claude",
        "baseArgs": ["-p", "--output-format", "json"],
        "promptVia": "stdin",
        "modelFlag": "--model",
        "listModels": False,
    },
    "codex": {
        "label": "Codex CLI",
        "exe": "codex",
        "baseArgs": [
            "exec",
            "--ephemeral",
            "--sandbox",
            "read-only",
            "--skip-git-repo-check",
            "--color",
            "never",
            "--json",
            "-c",
            'approval_policy="never"',
        ],
        "promptVia": "stdin",
        "modelFlag": "-m",
        "listModels": True,
    },
    "opencode": {
        "label": "OpenCode",
        "exe": "opencode",
        "baseArgs": ["run", "--format", "json"],
        "promptVia": "stdin",
        "modelFlag": "-m",
        "listModels": True,
    },
    "gemini": {
        "label": "Gemini CLI",
        "exe": "gemini",
        "baseArgs": [],
        "promptVia": "stdin",
        "modelFlag": "-m",
        "listModels": False,
    },
    "antigravity": {
        "label": "Antigravity (agy)",
        "exe": "agy",
        "baseArgs": ["--output-format", "json", "--no-server"],
        "promptVia": "stdin",
        "modelFlag": "--model",
        "listModels": True,
    },
    "custom": {
        "label": "Custom command",
        "exe": "",
        "baseArgs": [],
        "promptVia": "arg",
        "modelFlag": "--model",
        "listModels": False,
    },
}


def _now():
    return datetime.now(timezone.utc).isoformat()


def _load(key, default):
    v = store.get_setting(key, default)
    return v if v is not None else default


# --- Tools (REQ EXT-1, EXT-2) ---------------------------------------------------


def list_tools() -> list[dict]:
    """All configured tools, with their model counts."""
    counts = {tid: len(rows) for tid, rows in _load(TOOL_MODELS_KEY, {}).items()}
    out = []
    for t in _load(TOOLS_KEY, []):
        q = dict(t)
        q.setdefault("path", "")
        q.setdefault("args", "")
        q.setdefault("template", "")
        q.setdefault("modelFlag", "")
        q.setdefault("timeoutSec", 600)
        q.setdefault("enabled", True)
        q.setdefault("notes", "")
        q["models"] = counts.get(t.get("id", ""), 0)
        out.append(q)
    return out


def get_tool_raw(tid: str) -> dict | None:
    """Internal: the raw tool record."""
    for t in _load(TOOLS_KEY, []):
        if t.get("id") == tid:
            return t
    return None


def add_tool(name: str, kind: str, path: str = "", args: str = "",
             template: str = "", model_flag: str = "", timeout_sec: int = 600,
             notes: str = "") -> dict:
    """Create a tool. Kind presets fill the executable defaults (REQ EXT-2)."""
    kind = kind if kind in TOOL_KINDS else "custom"
    preset = TOOL_PRESETS[kind]
    tid = "tool_" + secrets.token_hex(4)
    doc = {
        "id": tid,
        "name": (name or preset["label"])[:80],
        "kind": kind,
        "path": str(path or preset["exe"]).strip(),
        "args": str(args or "").strip(),
        "template": str(template or "").strip(),
        "modelFlag": str(model_flag or preset["modelFlag"]).strip(),
        "timeoutSec": max(15, min(7200, int(timeout_sec or 600))),
        "enabled": True,
        "notes": str(notes)[:200],
        "created": _now(),
    }
    tools = _load(TOOLS_KEY, [])
    tools.append(doc)
    store.put_setting(TOOLS_KEY, tools)
    return doc


def update_tool(tid: str, patch: dict) -> dict | None:
    tools = _load(TOOLS_KEY, [])
    for t in tools:
        if t["id"] != tid:
            continue
        if "name" in patch and str(patch["name"] or "").strip():
            t["name"] = str(patch["name"]).strip()[:80]
        for field, cast in (("path", str), ("args", str), ("template", str),
                            ("modelFlag", str), ("notes", str)):
            if field in patch:
                t[field] = cast(patch[field] or "").strip() if field != "notes" else str(patch[field])[:200]
        if "timeoutSec" in patch:
            try:
                t["timeoutSec"] = max(15, min(7200, int(patch["timeoutSec"] or 600)))
            except (TypeError, ValueError):
                pass
        if patch.get("kind") in TOOL_KINDS:
            t["kind"] = patch["kind"]
        if "enabled" in patch:
            t["enabled"] = bool(patch["enabled"])
        store.put_setting(TOOLS_KEY, tools)
        q = dict(t)
        q["models"] = len(_load(TOOL_MODELS_KEY, {}).get(tid, []))
        return q
    return None


def delete_tool(tid: str) -> bool:
    tools = [t for t in _load(TOOLS_KEY, []) if t.get("id") != tid]
    store.put_setting(TOOLS_KEY, tools)
    models = _load(TOOL_MODELS_KEY, {})
    models.pop(tid, None)
    store.put_setting(TOOL_MODELS_KEY, models)
    # clear stage/global defaults referencing this tool
    stages_key, global_key = "ai_stages", "ai_global_default"
    stages = {k: v for k, v in _load(stages_key, {}).items() if v.get("toolId") != tid}
    store.put_setting(stages_key, stages)
    g = _load(global_key, None)
    if g and g.get("toolId") == tid:
        store.put_setting(global_key, None)
    return True


# --- Tool models (REQ EXT-4) ----------------------------------------------------

# Same shape and behaviour as provider models in api/ai_store.py: fetch where
# the tool supports it, always manual add, starred pin first.


def list_models(tid: str) -> list[dict]:
    rows = _load(TOOL_MODELS_KEY, {}).get(tid, [])
    return sorted(
        rows,
        key=lambda m: (
            not m.get("starred"),
            bool(m.get("hidden")),
            str(m.get("id", "")).lower(),
        ),
    )


def merge_models(tid: str, fetched: list, *, source="fetched") -> list[dict]:
    """Merge fetched model ids or metadata dicts; manual/starred entries survive."""
    rows = {m["id"]: dict(m) for m in _load(TOOL_MODELS_KEY, {}).get(tid, [])}
    for entry in fetched or []:
        if isinstance(entry, dict):
            mid = str(entry.get("id") or "").strip()
            meta = {
                k: entry[k]
                for k in ("label", "provider", "description", "hidden")
                if k in entry and entry[k] not in (None, "")
            }
        else:
            mid = str(entry).strip()
            meta = {}
        if not mid or len(mid) > 160:
            continue
        if mid not in rows:
            doc = {"id": mid, "starred": False, "source": source, "added": _now()}
            doc.update(meta)
            rows[mid] = doc
        else:
            rows[mid]["source"] = source
            if "hidden" not in meta:
                rows[mid].pop("hidden", None)
            rows[mid].update(meta)
    _save_models(tid, list(rows.values()))
    return list_models(tid)


def add_manual_model(tid: str, mid: str) -> dict | None:
    rows = {m["id"]: m for m in _load(TOOL_MODELS_KEY, {}).get(tid, [])}
    mid = str(mid).strip()
    if not mid or len(mid) > 160:
        return None
    if mid not in rows:
        rows[mid] = {"id": mid, "starred": False, "source": "manual", "added": _now()}
        _save_models(tid, list(rows.values()))
    return {"id": mid, "starred": False, "source": "manual", "added": _now()}


def delete_model(tid: str, mid: str) -> bool:
    rows = [m for m in _load(TOOL_MODELS_KEY, {}).get(tid, []) if m.get("id") != mid]
    _save_models(tid, rows)
    return True


def toggle_star(tid: str, mid: str) -> dict | None:
    rows = _load(TOOL_MODELS_KEY, {}).get(tid, [])
    for m in rows:
        if m.get("id") == mid:
            m["starred"] = not m.get("starred")
            _save_models(tid, rows)
            return m
    return None


def _save_models(tid: str, rows: list[dict]) -> None:
    all_models = _load(TOOL_MODELS_KEY, {})
    all_models[tid] = rows
    store.put_setting(TOOL_MODELS_KEY, all_models)


def record_test_result(tid: str, result: dict) -> dict | None:
    """Persist last connection test metadata on the tool record."""
    tools = _load(TOOLS_KEY, [])
    for t in tools:
        if t.get("id") != tid:
            continue
        t["lastTest"] = {
            "ok": bool(result.get("ok")),
            "message": str(result.get("message") or "")[:300],
            "model": str(result.get("model") or "")[:160],
            "latencyMs": result.get("latencyMs"),
            "at": _now(),
        }
        store.put_setting(TOOLS_KEY, tools)
        return t["lastTest"]
    return None


def all_models() -> dict[str, list[dict]]:
    return {
        tid: sorted(
            rows,
            key=lambda m: (
                not m.get("starred"),
                bool(m.get("hidden")),
                str(m.get("id", "")).lower(),
            ),
        )
        for tid, rows in _load(TOOL_MODELS_KEY, {}).items()
    }


def status() -> dict:
    tools = _load(TOOLS_KEY, [])
    return {"tools": len(tools), "toolsEnabled": len([t for t in tools if t.get("enabled", True)])}
