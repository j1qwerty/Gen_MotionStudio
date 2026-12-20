"""AI provider configuration storage (studio-prompt.md section 11, Phase 3).

Providers, their models, and per-stage defaults live in the app-level
``settings`` table (local SQLite in ``data/``, which never ships in bundles
or zips). API keys are stored locally only:

- they are NEVER returned in full by any route (masked to the last 4 chars),
- they are never written to logs,
- they are never included in exported project bundles.

AI stays optional (REQ AI-9): with zero providers configured the whole app
works exactly as before; prompts remain copyable.
"""
from __future__ import annotations

import secrets
from datetime import datetime, timezone

from . import store

PROVIDERS_KEY = "ai_providers"
MODELS_KEY = "ai_models"
STAGES_KEY = "ai_stages"
GLOBAL_KEY = "ai_global_default"

# provider kinds and their default base URLs (REQ AI-2)
KINDS = ["openai", "anthropic", "ollama", "lmstudio", "custom"]
KIND_PRESETS = {
    "openai": {
        "label": "OpenAI (ChatGPT-compatible)",
        "baseUrl": "https://api.openai.com/v1",
        "protocol": "openai",
        "needsKey": True,
    },
    "anthropic": {
        "label": "Anthropic (Claude-compatible)",
        "baseUrl": "https://api.anthropic.com",
        "protocol": "anthropic",
        "needsKey": True,
    },
    "ollama": {
        "label": "Ollama (local)",
        "baseUrl": "http://127.0.0.1:11434/v1",
        "protocol": "openai",
        "needsKey": False,
    },
    "lmstudio": {
        "label": "LM Studio (local)",
        "baseUrl": "http://127.0.0.1:1234/v1",
        "protocol": "openai",
        "needsKey": False,
    },
    "custom": {
        "label": "Custom OpenAI-compatible endpoint",
        "baseUrl": "",
        "protocol": "openai",
        "needsKey": False,
    },
}


def _now():
    return datetime.now(timezone.utc).isoformat()


def _load(key, default):
    v = store.get_setting(key, default)
    return v if v is not None else default


def mask_key(key: str) -> str:
    """Mask a stored key for display: keep only the last 4 characters."""
    if not key:
        return ""
    tail = key[-4:] if len(key) >= 4 else "…"
    return "••••" + tail


# --- Providers ----------------------------------------------------------------


def list_providers() -> list[dict]:
    """All providers, with masked keys (safe to return to the UI)."""
    out = []
    for p in _load(PROVIDERS_KEY, []):
        q = dict(p)
        q["apiKey"] = mask_key(p.get("apiKey", ""))
        q["hasKey"] = bool(p.get("apiKey"))
        q.setdefault("models", 0)
        q["models"] = len(_load(MODELS_KEY, {}).get(p.get("id", ""), []))
        q.setdefault("enabled", True)
        q.setdefault("notes", "")
        out.append(q)
    return out


def get_provider_raw(pid: str) -> dict | None:
    """Internal: the raw provider record (with the real key)."""
    for p in _load(PROVIDERS_KEY, []):
        if p.get("id") == pid:
            return p
    return None


def add_provider(name: str, kind: str, base_url: str = "", api_key: str = "",
                 notes: str = "") -> dict:
    """Create a provider (REQ AI-2: many providers side by side)."""
    kind = kind if kind in KINDS else "custom"
    preset = KIND_PRESETS[kind]
    pid = "prov_" + secrets.token_hex(4)
    doc = {
        "id": pid,
        "name": (name or preset["label"])[:80],
        "kind": kind,
        "baseUrl": (base_url or preset["baseUrl"]).strip(),
        "apiKey": str(api_key or "").strip(),
        "enabled": True,
        "notes": str(notes)[:200],
        "created": _now(),
    }
    providers = _load(PROVIDERS_KEY, [])
    providers.append(doc)
    store.put_setting(PROVIDERS_KEY, providers)
    return doc


def update_provider(pid: str, patch: dict) -> dict | None:
    """Update provider fields. An empty apiKey means "keep the stored key"."""
    providers = _load(PROVIDERS_KEY, [])
    for p in providers:
        if p["id"] != pid:
            continue
        if "name" in patch and str(patch["name"] or "").strip():
            p["name"] = str(patch["name"]).strip()[:80]
        if "baseUrl" in patch:
            p["baseUrl"] = str(patch["baseUrl"] or "").strip()
        if "notes" in patch:
            p["notes"] = str(patch["notes"] or "")[:200]
        if patch.get("kind") in KINDS:
            p["kind"] = patch["kind"]
        if "enabled" in patch:
            p["enabled"] = bool(patch["enabled"])
        if patch.get("apiKey"):
            p["apiKey"] = str(patch["apiKey"]).strip()
        store.put_setting(PROVIDERS_KEY, providers)
        q = dict(p)
        q["apiKey"] = mask_key(p.get("apiKey", ""))
        q["hasKey"] = bool(p.get("apiKey"))
        return q
    return None


def delete_provider(pid: str) -> bool:
    providers = [p for p in _load(PROVIDERS_KEY, []) if p.get("id") != pid]
    store.put_setting(PROVIDERS_KEY, providers)
    models = _load(MODELS_KEY, {})
    models.pop(pid, None)
    store.put_setting(MODELS_KEY, models)
    # clear stage/global defaults referencing this provider
    stages = {k: v for k, v in _load(STAGES_KEY, {}).items() if v.get("providerId") != pid}
    store.put_setting(STAGES_KEY, stages)
    g = _load(GLOBAL_KEY, None)
    if g and g.get("providerId") == pid:
        store.put_setting(GLOBAL_KEY, None)
    return True


# --- Models (REQ AI-3, AI-4) --------------------------------------------------


def list_models(pid: str) -> list[dict]:
    """Models of one provider, starred pinned first (REQ AI-4)."""
    rows = _load(MODELS_KEY, {}).get(pid, [])
    return sorted(rows, key=lambda m: (not m.get("starred"), str(m.get("id", "")).lower()))


def merge_models(pid: str, fetched: list[str], *, source="fetched") -> list[dict]:
    """Merge fetched model ids into the store; manual/starred entries survive."""
    rows = {m["id"]: m for m in _load(MODELS_KEY, {}).get(pid, [])}
    for mid in fetched or []:
        mid = str(mid).strip()
        if not mid or len(mid) > 160:
            continue
        if mid not in rows:
            rows[mid] = {"id": mid, "starred": False, "source": source, "added": _now()}
        else:
            rows[mid]["source"] = source  # seen again through a refresh
    _save_models(pid, list(rows.values()))
    return list_models(pid)


def add_manual_model(pid: str, mid: str) -> dict | None:
    rows = {m["id"]: m for m in _load(MODELS_KEY, {}).get(pid, [])}
    mid = str(mid).strip()
    if not mid or len(mid) > 160:
        return None
    if mid not in rows:
        rows[mid] = {"id": mid, "starred": False, "source": "manual", "added": _now()}
        _save_models(pid, list(rows.values()))
    return {"id": mid, "starred": False, "source": "manual", "added": _now()}


def delete_model(pid: str, mid: str) -> bool:
    rows = [m for m in _load(MODELS_KEY, {}).get(pid, []) if m.get("id") != mid]
    _save_models(pid, rows)
    return True


def toggle_star(pid: str, mid: str) -> dict | None:
    rows = _load(MODELS_KEY, {}).get(pid, [])
    for m in rows:
        if m.get("id") == mid:
            m["starred"] = not m.get("starred")
            _save_models(pid, rows)
            return m
    return None


def _save_models(pid: str, rows: list[dict]) -> None:
    all_models = _load(MODELS_KEY, {})
    all_models[pid] = rows
    store.put_setting(MODELS_KEY, all_models)


def all_models() -> dict[str, list[dict]]:
    """Every model of every provider, starred first (global picker)."""
    return {pid: sorted(rows, key=lambda m: (not m.get("starred"), str(m.get("id", "")).lower()))
            for pid, rows in _load(MODELS_KEY, {}).items()}


# --- Stage defaults (REQ AI-5) ------------------------------------------------


def get_stage_default(stage: str) -> dict | None:
    return _load(STAGES_KEY, {}).get(stage) or None


def set_stage_default(stage: str, backend: str, provider_id: str = "", tool_id: str = "", model: str = "") -> dict:
    stages = _load(STAGES_KEY, {})
    if not backend and not provider_id and not tool_id and not model:
        stages.pop(stage, None)
    else:
        stages[stage] = {
            "backend": backend or ("provider" if provider_id else "tool"),
            "providerId": provider_id,
            "toolId": tool_id,
            "model": model,
        }
    store.put_setting(STAGES_KEY, stages)
    return stages.get(stage) or {}


def get_global_default() -> dict | None:
    return _load(GLOBAL_KEY, None)


def set_global_default(backend: str, provider_id: str = "", tool_id: str = "", model: str = "") -> dict | None:
    if not backend and not provider_id and not tool_id and not model:
        store.put_setting(GLOBAL_KEY, None)
        return None
    doc = {
        "backend": backend or ("provider" if provider_id else "tool"),
        "providerId": provider_id,
        "toolId": tool_id,
        "model": model,
    }
    store.put_setting(GLOBAL_KEY, doc)
    return doc


def status() -> dict:
    """Small boot payload for the UI (REQ AI-9 banner logic)."""
    providers = _load(PROVIDERS_KEY, [])
    enabled = [p for p in providers if p.get("enabled", True)]
    return {
        "providers": len(providers),
        "enabled": len(enabled),
        "stages": sum(1 for s in _load(STAGES_KEY, {}).values() if s),
        "anyDefault": bool(enabled),
    }
