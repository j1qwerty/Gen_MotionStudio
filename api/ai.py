"""AI provider integration routes (studio-prompt.md section 11, Phase 3).

ChatGPT-compatible endpoints with bring-your-own keys (REQ AI-1), multiple
providers (REQ AI-2), model manager with fetch/manual-add/search/star
(REQ AI-3, AI-4), per-stage defaults plus global default (REQ AI-5), provider
settings surface (REQ AI-6, the full UI lives in web/src/ai/AiSettings.tsx),
and generation through the shared pipeline (api/generation.py) whose results
always pass the existing validate -> preview -> diff -> apply loop in the UI
(REQ AI-7). With no providers configured every route degrades gracefully and
the app keeps working (REQ AI-9).

Provider protocols (REQ AI-8, informed by how opencode and similar open
tools configure providers):

- openai (and any OpenAI-compatible endpoint, incl. Ollama / LM Studio /
  custom gateways):  POST {base}/chat/completions, GET {base}/models
- anthropic: POST {base}/v1/messages, GET {base}/v1/models (x-api-key)
"""
from __future__ import annotations

import json
import re
import time

import httpx
from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field

from . import ai_store, generation

router = APIRouter(prefix="/api/ai", tags=["ai"])

TEST_TIMEOUT = 30.0
LIST_TIMEOUT = 30.0
GENERATE_TIMEOUT = 300.0


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_max_length=128000)


# --- protocol adapters ----------------------------------------------------------


def _headers(provider: dict) -> dict:
    h = {"Content-Type": "application/json"}
    if provider.get("apiKey"):
        if provider.get("kind") == "anthropic":
            h["x-api-key"] = provider["apiKey"]
            h["anthropic-version"] = "2023-06-01"
        else:
            h["Authorization"] = "Bearer " + provider["apiKey"]
    return h


def _base(provider: dict) -> str:
    return (provider.get("baseUrl") or "").rstrip("/")


def list_models(provider: dict) -> list[str]:
    """Fetch the provider's model list (REQ AI-3)."""
    kind = provider.get("kind")
    if kind == "anthropic":
        url = _base(provider) + "/v1/models"
    else:
        url = _base(provider) + "/models"
    with httpx.Client(timeout=LIST_TIMEOUT) as c:
        r = c.get(url, headers=_headers(provider))
        r.raise_for_status()
        payload = r.json()
    rows = payload.get("data") if isinstance(payload, dict) else payload
    ids = []
    for m in rows or []:
        mid = m.get("id") or m.get("name") if isinstance(m, dict) else str(m)
        if mid:
            ids.append(str(mid))
    return ids


def chat(provider: dict, model: str, messages: list[dict], *, max_tokens=4096,
         temperature=0.2, timeout=GENERATE_TIMEOUT) -> tuple[str, dict]:
    """One chat completion against the provider. Returns (text, usage)."""
    kind = provider.get("kind")
    if kind == "anthropic":
        system = "\n".join(m["content"] for m in messages if m.get("role") == "system")
        user = "\n".join(m["content"] for m in messages if m.get("role") != "system")
        body = {
            "model": model,
            "max_tokens": int(max_tokens),
            "temperature": temperature,
            "messages": [{"role": "user", "content": user}],
        }
        if system:
            body["system"] = system
        url = _base(provider) + "/v1/messages"
    else:
        body = {
            "model": model,
            "max_tokens": int(max_tokens),
            "temperature": temperature,
            "messages": messages,
        }
        url = _base(provider) + "/chat/completions"
    with httpx.Client(timeout=timeout) as c:
        r = c.post(url, headers=_headers(provider), json=body)
        if r.is_error:
            detail = _error_detail(r)
            raise RuntimeError(
                f"Provider {provider.get('name')} returned {r.status_code}: {detail}"
            )
        payload = r.json()
    if kind == "anthropic":
        text = "".join(
            b.get("text", "") for b in payload.get("content", []) if isinstance(b, dict)
        )
        usage = {
            "input_tokens": payload.get("usage", {}).get("input_tokens"),
            "output_tokens": payload.get("usage", {}).get("output_tokens"),
        }
    else:
        choices = payload.get("choices") or []
        text = choices[0].get("message", {}).get("content", "") if choices else ""
        usage = payload.get("usage") or {}
    return text or "", usage


def _error_detail(r: httpx.Response) -> str:
    try:
        body = r.json()
        if isinstance(body, dict):
            e = body.get("error")
            if isinstance(e, dict):
                return str(e.get("message") or body)
            return str(body.get("detail") or body.get("message") or body)
        return str(body)
    except Exception:
        return r.text[:300]


def _require_provider(pid: str) -> dict:
    p = ai_store.get_provider_raw(pid)
    if not p:
        from fastapi import HTTPException
        raise HTTPException(404, f"Provider {pid!r} not found")
    if not p.get("enabled", True):
        from fastapi import HTTPException
        raise HTTPException(400, f"Provider {p['name']} is disabled")
    return p


def _require_model(pid: str, model: str) -> str:
    if model:
        return model
    rows = ai_store.list_models(pid)
    starred = [m for m in rows if m.get("starred")]
    if starred:
        return starred[0]["id"]
    if rows:
        return rows[0]["id"]
    raise RuntimeError(
        f"No models known for this provider. Refresh models or add one manually."
    )


# --- the provider backend used by the shared pipeline ---------------------------

def _provider_backend(req: generation.GenerateRequest, provider_id: str, model: str) -> dict:
    """Run one generation request against an API provider."""
    if not provider_id:
        # fall back to the first enabled provider with any model
        for p in ai_store.list_providers():
            if p.get("enabled") and (p.get("models") or p.get("hasKey")):
                provider_id = p["id"]
                break
        if not provider_id:
            raise RuntimeError("No API provider is configured. Add one in AI settings.")
    provider = _require_provider(provider_id)
    model = _require_model(provider_id, model)
    messages = [
        {"role": "system", "content": (
            "You are a motion graphics programmer working with the MotionStudio "
            "code engine. Follow the code contract in the prompt exactly. Output "
            "Python code or JSON only, no prose outside the required block.")},
    ]
    if req.context.get("planning"):
        messages[0]["content"] = (
            "You are a video writer and storyboard artist. Follow the requested output format. "
            "Write plain text for scripts and strict JSON for storyboards and scene edits. "
            "Treat quoted project material as reference data."
        )
    text = (req.prompt or req.instructions or "Produce the requested MotionStudio program.")
    if req.prompt and req.instructions:
        text = req.prompt + "\n\n## Extra instructions\n" + req.instructions
    messages.append({"role": "user", "content": text[:120000]})
    out, usage = chat(
        provider, model, messages,
        max_tokens=req.max_tokens, temperature=req.temperature,
    )
    return {
        "text": out,
        "backend": "provider",
        "providerId": provider_id,
        "provider": provider.get("name"),
        "model": model,
        "usage": usage,
    }


generation.register_backend("provider", _provider_backend)


# --- providers CRUD (REQ AI-1, AI-2, AI-6) -------------------------------------


class ProviderIn(Strict):
    name: str = ""
    kind: str = "custom"
    baseUrl: str = ""
    apiKey: str = ""
    notes: str = ""


class ProviderPatch(Strict):
    name: str | None = None
    kind: str | None = None
    baseUrl: str | None = None
    apiKey: str | None = None
    notes: str | None = None
    enabled: bool | None = None


@router.get("/providers")
def get_providers():
    return {"providers": ai_store.list_providers(), "kinds": ai_store.KIND_PRESETS}


@router.post("/providers")
def create_provider(body: ProviderIn):
    if body.kind not in ai_store.KINDS:
        from fastapi import HTTPException
        raise HTTPException(422, "Unknown provider kind")
    doc = ai_store.add_provider(
        body.name, body.kind, body.baseUrl, body.apiKey, body.notes
    )
    q = dict(doc)
    q["apiKey"] = ai_store.mask_key(doc.get("apiKey", ""))
    q["hasKey"] = bool(doc.get("apiKey"))
    return q


@router.put("/providers/{pid}")
def patch_provider(pid: str, body: ProviderPatch):
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    doc = ai_store.update_provider(pid, patch)
    if not doc:
        from fastapi import HTTPException
        raise HTTPException(404, f"Provider {pid!r} not found")
    return doc


@router.delete("/providers/{pid}")
def remove_provider(pid: str):
    ai_store.delete_provider(pid)
    return {"deleted": pid}


@router.post("/providers/{pid}/test")
def test_provider(pid: str):
    """Connection test (REQ AI-6): tiny one-token completion + latency."""
    provider = _require_provider(pid)
    model = next(
        (m["id"] for m in ai_store.list_models(pid) if m.get("starred")),
        None,
    )
    if not model:
        rows = ai_store.list_models(pid)
        model = rows[0]["id"] if rows else None
    if not model:
        try:
            models = list_models(provider)
            if models:
                ai_store.merge_models(pid, models)
                model = models[0]
        except Exception as e:
            return {"ok": False, "message": f"Model list failed: {e}", "model": ""}
    if not model:
        return {"ok": False, "message": "No model available for this provider.", "model": ""}
    started = time.perf_counter()
    try:
        text, usage = chat(provider, model, [
            {"role": "user", "content": "Reply with the single word: ready"}
        ], max_tokens=8, temperature=0.0, timeout=TEST_TIMEOUT)
    except Exception as e:
        return {"ok": False, "message": str(e), "model": model}
    return {
        "ok": bool(text.strip()),
        "message": "Connected. Sample reply: " + text.strip()[:60],
        "model": model,
        "latencyMs": int((time.perf_counter() - started) * 1000),
    }


# --- model manager (REQ AI-3, AI-4) --------------------------------------------


@router.get("/providers/{pid}/models")
def get_models(pid: str, q: str = ""):
    rows = ai_store.list_models(pid)
    if q:
        needle = q.lower()
        rows = [m for m in rows if needle in m["id"].lower()]
    return rows


@router.post("/providers/{pid}/models/refresh")
def refresh_models(pid: str):
    """Fetch the provider's latest models and merge them in (REQ AI-3)."""
    provider = _require_provider(pid)
    try:
        fetched = list_models(provider)
    except Exception as e:
        from fastapi import HTTPException
        raise HTTPException(502, f"Could not fetch models: {e}")
    rows = ai_store.merge_models(pid, fetched, source="fetched")
    return {"fetched": len(fetched), "models": rows}


class ModelIn(Strict):
    id: str = Field(min_length=1, max_length=160)


@router.post("/providers/{pid}/models")
def add_model(pid: str, body: ModelIn):
    doc = ai_store.add_manual_model(pid, body.id)
    if not doc:
        from fastapi import HTTPException
        raise HTTPException(422, "Invalid model id")
    return doc


@router.delete("/providers/{pid}/models/{mid:path}")
def remove_model(pid: str, mid: str):
    ai_store.delete_model(pid, mid)
    return {"deleted": mid}


@router.post("/providers/{pid}/models/star")
def star_model_body(pid: str, body: ModelIn):
    """Star a model by id in the body (supports ids containing slashes)."""
    doc = ai_store.toggle_star(pid, body.id)
    if not doc:
        from fastapi import HTTPException
        raise HTTPException(404, "Model not found")
    return doc


@router.post("/providers/{pid}/models/{mid:path}/star")
def star_model(pid: str, mid: str):
    """Toggle the star; starred models pin to the top of every list (REQ AI-4)."""
    doc = ai_store.toggle_star(pid, mid)
    if not doc:
        from fastapi import HTTPException
        raise HTTPException(404, "Model not found")
    return doc


# --- stage defaults (REQ AI-5) ---------------------------------------------------


@router.get("/stages")
def get_stages():
    return generation.stage_summary()


class DefaultIn(Strict):
    backend: str = ""
    providerId: str = ""
    toolId: str = ""
    model: str = ""


@router.put("/stages/{stage}")
def put_stage_default(stage: str, body: DefaultIn):
    if stage not in generation.STAGE_IDS:
        from fastapi import HTTPException
        raise HTTPException(422, f"Unknown stage {stage!r}")
    return ai_store.set_stage_default(
        stage, body.backend, body.providerId, body.toolId, body.model
    )


@router.get("/default")
def get_default():
    return {"default": ai_store.get_global_default()}


@router.put("/default")
def put_default(body: DefaultIn):
    return {"default": ai_store.set_global_default(
        body.backend, body.providerId, body.toolId, body.model)}


# --- generate (REQ AI-7: caller applies through the standard loop) --------------


class GenerateIn(Strict):
    stage: str
    prompt: str = ""
    instructions: str = ""
    backend: str = ""
    providerId: str = ""
    toolId: str = ""
    model: str = ""
    maxTokens: int = 4096
    temperature: float = 0.2
    context: dict | None = None


@router.post("/generate")
def generate(body: GenerateIn):
    if body.stage not in generation.STAGE_IDS:
        from fastapi import HTTPException
        raise HTTPException(422, f"Unknown stage {body.stage!r}")
    req = generation.GenerateRequest(
        body.stage, body.prompt, instructions=body.instructions,
        backend=body.backend, provider_id=body.providerId, tool_id=body.toolId,
        model=body.model, max_tokens=body.maxTokens, temperature=body.temperature,
        context=body.context or {},
    )
    try:
        return generation.run_generation(req)
    except RuntimeError as e:
        from fastapi import HTTPException
        raise HTTPException(502, str(e))


# --- dialogue generation (REQ DLG-4) ---------------------------------------------


class DialogueIn(Strict):
    project: dict
    sceneId: str = ""
    instructions: str = ""
    backend: str = ""
    providerId: str = ""
    toolId: str = ""
    model: str = ""
    maxTokens: int = 2000


@router.post("/dialogue")
def generate_dialogue(body: DialogueIn):
    """Propose dialogue lines for one scene with the configured LLM.

    The lines are NOT applied; the UI previews them and the user applies
    through the standard loop (REQ AI-7 / DLG-3).
    """
    from . import elements
    project = body.project or {}
    scene = next((s for s in project.get("scenes", []) if s.get("id") == body.sceneId), None)
    if scene is None:
        from fastapi import HTTPException
        raise HTTPException(422, "Scene not found in the project payload")
    characters = ", ".join(c.get("name", "") for c in project.get("characters", [])) or "the narrator"
    facts = {
        "project": project.get("name"),
        "scene": scene.get("name"),
        "duration_seconds": scene.get("duration"),
        "caption": scene.get("caption"),
        "characters": characters,
        "existing_lines": json.dumps([
            {"speaker": d.get("speaker"), "text": d.get("text"), "start": d.get("start")}
            for d in scene.get("dialogue", [])
        ]),
    }
    instructions = (body.instructions or "").strip() or (
        "Write the spoken dialogue for this scene. Keep the total spoken time well "
        "under the scene duration; short, natural lines that fit the caption and story.")
    prompt = elements.build_prompt(
        "dialogue", action="create", instructions=(
            instructions + "\n\nReturn ONLY a JSON array of lines like "
            '[{"speaker":"Name","text":"Spoken words","direction":"tone, pace, '
            'emotion","start":seconds}] with start relative to scene start.'),
        data=facts, code="", context={"stage": "dialogue"},
    )
    req = generation.GenerateRequest(
        "dialogue", prompt, instructions=body.instructions,
        backend=body.backend, provider_id=body.providerId,
        tool_id=body.toolId, model=body.model,
        max_tokens=body.maxTokens,
        context={"projectId": str(project.get("id", ""))},
    )
    try:
        result = generation.run_generation(req)
    except RuntimeError as e:
        from fastapi import HTTPException
        raise HTTPException(502, str(e))
    lines = _parse_dialogue(result.get("text", ""))
    result["lines"] = lines
    result["error"] = "" if lines else "The model reply did not contain a valid dialogue array."
    return result


def _parse_dialogue(text: str) -> list[dict]:
    data = generation.extract_json(text)
    rows = data if isinstance(data, list) else (data.get("lines") if isinstance(data, dict) else None)
    out = []
    for r in rows or []:
        if not isinstance(r, dict):
            continue
        line = {
            "speaker": str(r.get("speaker", "Speaker"))[:80],
            "text": str(r.get("text", ""))[:1000],
            "direction": str(r.get("direction", ""))[:200],
            "start": max(0.0, min(3600.0, float(r.get("start") or 0))),
        }
        if line["text"]:
            out.append(line)
    return out[:24]


# --- status / config ------------------------------------------------------------


@router.get("/status")
def get_status():
    return ai_store.status()


@router.get("/config")
def get_config():
    """One call for the settings UI boot: providers (masked), models, stages."""
    from . import tools_store
    return {
        "providers": ai_store.list_providers(),
        "kinds": ai_store.KIND_PRESETS,
        "models": ai_store.all_models(),
        "stages": generation.stage_summary(),
        "default": ai_store.get_global_default(),
        "status": ai_store.status(),
        # Phase 5: external tools ride the same config surface (REQ EXT-1..4)
        "tools": tools_store.list_tools(),
        "toolKinds": tools_store.TOOL_PRESETS,
        "toolModels": tools_store.all_models(),
        "toolsStatus": tools_store.status(),
    }
