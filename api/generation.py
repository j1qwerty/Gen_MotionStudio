"""Reusable AI generation pipeline (studio-prompt.md section 11, Phase 3).

This module is the shared spine for every AI-backed call in the app:

- the HTTP routes in ``api/ai.py`` (AI Assist, Library, dialogue generation),
- the CLI ``generate`` commands (Phase 4, REQ CLI-1), and
- external coding-agent tools (Phase 5, REQ EXT-3) —

all resolve a *stage* to a configured backend (an API provider or, later, an
external CLI tool), send the same prompt, and return raw text that the caller
must push through the standard validate -> preview -> diff -> apply loop
(REQ AI-7 / REQ EXT-3: nothing is applied silently).

Phase 5 registers additional backends through :func:`register_backend`.
"""
from __future__ import annotations

import json
import re
import time
from datetime import datetime, timezone

# --- Stage registry (REQ AI-5) ----------------------------------------------

# Every stage of the app that can select a different provider/model, with a
# settable default per stage plus a global default.
STAGES: list[dict] = [
    {"id": "character", "label": "Character create / edit", "kinds": ["character"]},
    {"id": "scene", "label": "Scene", "kinds": ["scene"]},
    {"id": "animation", "label": "Animation (motion preset)", "kinds": ["animation"]},
    {"id": "effect", "label": "Effect", "kinds": ["effect"]},
    {"id": "style", "label": "Art style", "kinds": ["style"]},
    {"id": "palette", "label": "Color palette", "kinds": ["palette"]},
    {"id": "sound", "label": "Sound / score", "kinds": ["sound"]},
    {"id": "dialogue", "label": "Dialogue", "kinds": ["dialogue"]},
    {"id": "video", "label": "Full-video generation", "kinds": ["project"]},
    {"id": "patch", "label": "Patch / apply review", "kinds": []},
]
STAGE_IDS = [s["id"] for s in STAGES]
STAGE_LABELS = {s["id"]: s["label"] for s in STAGES}


def stage_for_element_kind(kind: str) -> str:
    """Map a library element kind to its generation stage."""
    return {
        "character": "character",
        "scene": "scene",
        "animation": "animation",
        "effect": "effect",
        "style": "style",
        "palette": "palette",
        "sound": "sound",
        "dialogue": "dialogue",
        "snippet": "scene",
    }.get(kind, "scene")


def stage_for_project_group(group: str, kind: str = "") -> str:
    """Map an AI Assist scope group (project JSON path) to a stage."""
    return {
        "project": "video",
        "scenes": "scene",
        "layers": "scene",
        "styles": "style",
        "characters": "character",
        "presets": {"motion": "animation"}.get(kind, kind if kind in STAGE_IDS else "scene"),
        "audio": "sound",
        "templates": "scene",
    }.get(group, "scene")


# --- Backend resolution --------------------------------------------------------

# Backends registered by id. Phase 3 registers the API-provider backend from
# api/ai.py; Phase 5 registers external tool backends from api/external_tools.py.
_BACKENDS: dict[str, callable] = {}


def register_backend(backend_id: str, handler) -> None:
    """Register a callable ``(request) -> dict`` backend runner."""
    _BACKENDS[backend_id] = handler


def available_backends() -> list[str]:
    return sorted(_BACKENDS)


def _transcript_safe(text: str) -> str:
    """Keep accidental credentials out of local transcript files."""
    text = str(text or "")
    text = re.sub(r"(?i)(\b(?:api[_-]?key|access[_-]?token|password|secret)\b\s*[:=]\s*)([^\s,;]+)",
                  r"\1[redacted]", text)
    return re.sub(r"(?i)\bBearer\s+[A-Za-z0-9._~+/-]+=*", "Bearer [redacted]", text)


class GenerateRequest:
    """One generation request flowing through the pipeline.

    ``backend`` is ``"provider"`` (Phase 3) or ``"tool"`` (Phase 5);
    ``provider_id`` / ``tool_id`` / ``model`` are optional per-call overrides.
    When nothing is set, the stage default (or the global default) is used.
    """

    __slots__ = (
        "stage", "prompt", "instructions", "backend", "provider_id",
        "tool_id", "model", "max_tokens", "temperature", "context",
    )

    def __init__(self, stage, prompt="", *, instructions="", backend="",
                 provider_id="", tool_id="", model="", max_tokens=4096,
                 temperature=0.2, context=None):
        assert stage in STAGE_IDS, f"Unknown stage {stage!r}"
        self.stage = stage
        self.prompt = str(prompt or "")
        self.instructions = str(instructions or "")
        self.backend = str(backend or "")
        self.provider_id = str(provider_id or "")
        self.tool_id = str(tool_id or "")
        self.model = str(model or "")
        self.max_tokens = int(max_tokens or 4096)
        self.temperature = float(temperature if temperature is not None else 0.2)
        self.context = context if isinstance(context, dict) else {}


def run_generation(req: GenerateRequest) -> dict:
    """Run one request against the resolved backend and return the result dict.

    The result always carries: text, backend, stage, elapsed_ms, and the
    backend-specific metadata (provider/model ids). Errors raise RuntimeError
    with an actionable message.
    """
    from . import ai_store

    # 1. explicit backend / provider / model overrides
    # 2. stage default
    # 3. global default
    backend, target, model = "", "", ""
    if req.backend or req.provider_id or req.tool_id:
        backend = req.backend or ("provider" if req.provider_id else "tool")
        target = req.provider_id or req.tool_id
        model = req.model
    else:
        default = ai_store.get_stage_default(req.stage) or ai_store.get_global_default()
        if default:
            backend, target, model = default.get("backend", "provider"), (
                default.get("providerId") or default.get("toolId") or ""), default.get("model", "")
    if req.model:
        model = req.model
    if not backend:
        # CLI convenience: with exactly one enabled backend, use it implicitly.
        # Phase 5: enabled external tools count as backends too (REQ EXT-3).
        from . import ai_store, tools_store
        enabled_providers = [p for p in ai_store.list_providers() if p.get("enabled", True)]
        enabled_tools = [t for t in tools_store.list_tools() if t.get("enabled", True)]
        if len(enabled_providers) + len(enabled_tools) == 1:
            if enabled_providers:
                backend, target = "provider", enabled_providers[0]["id"]
            else:
                backend, target = "tool", enabled_tools[0]["id"]
        elif len(enabled_providers) + len(enabled_tools) > 1:
            raise RuntimeError(
                "Multiple AI backends are configured (providers and/or tools). Set a "
                "stage default or global default in AI settings, or pass an explicit "
                "provider/tool and model."
            )
        else:
            raise RuntimeError(
                "No AI backend is configured for this stage. Add a provider in AI "
                "settings or an external tool in tool settings (or copy the prompt "
                "and use any tool yourself)."
            )
    handler = _BACKENDS.get(backend)
    if handler is None:
        raise RuntimeError(f"Unknown AI backend {backend!r}.")
    started = time.perf_counter()
    result = handler(req, target, model)
    result["stage"] = req.stage
    result["elapsed_ms"] = int((time.perf_counter() - started) * 1000)
    result.setdefault("text", "")
    # One transcript path for provider and external-tool generations. Context
    # is an identifier only; provider credentials and environment are never read.
    project_id = str(req.context.get("projectId", ""))
    scope = project_id if re.fullmatch(r"[A-Za-z0-9_-]{1,64}", project_id) else "unscoped"
    from . import store
    path = store.chat_directory() / f"{scope}.jsonl"
    with path.open("a", encoding="utf-8") as stream:
        stamp = now()
        stream.write(json.dumps({"at": stamp, "role": "user", "stage": req.stage,
                                 "text": _transcript_safe(req.prompt or req.instructions)}, ensure_ascii=False) + "\n")
        stream.write(json.dumps({"at": now(), "role": "assistant", "stage": req.stage,
                                 "backend": result.get("backend", ""), "model": result.get("model", ""),
                                 "text": _transcript_safe(result.get("text", ""))}, ensure_ascii=False) + "\n")
    return result


# --- Result helpers (shared by UI, CLI, and tools) ----------------------------


def extract_code(text: str) -> str:
    """Extract the single python code block (or the raw text) from a reply."""
    if not text:
        return ""
    blocks = re.findall(r"```(?:python|py)?\s*\n(.*?)```", text, re.S)
    if blocks:
        return max(blocks, key=len).strip()
    stripped = text.strip()
    if stripped.startswith("```"):
        return stripped.strip("`").strip()
    return stripped


def extract_json(text: str):
    """Best-effort extraction of the first JSON object/array in a reply."""
    if not text:
        return None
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


def now():
    return datetime.now(timezone.utc).isoformat()


def stage_summary() -> list[dict]:
    """Stage list with resolved defaults for UI/CLI display."""
    from . import ai_store
    out = []
    for s in STAGES:
        d = ai_store.get_stage_default(s["id"]) or {}
        out.append({**s, "default": d or None})
    return out
