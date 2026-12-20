"""External tool routes (studio-prompt.md section 13, Phase 5).

Tools CRUD + test + models + stage defaults — the same surface providers have
(REQ EXT-2, EXT-4). Mounted under ``/api/tools``. The tool backend itself is
registered in api/external_tools.py; this file is only the settings surface.
Importing this module (as api/main.py does) makes the tool backend available
to the shared pipeline everywhere generation runs (REQ EXT-3).
"""
from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict

from . import external_tools, tools_store

router = APIRouter(prefix="/api/tools", tags=["tools"])


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_max_length=128000)


class ToolIn(Strict):
    name: str = ""
    kind: str = "custom"
    path: str = ""
    args: str = ""
    template: str = ""
    modelFlag: str = ""
    timeoutSec: int = 600
    notes: str = ""


class ToolPatch(Strict):
    name: str | None = None
    kind: str | None = None
    path: str | None = None
    args: str | None = None
    template: str | None = None
    modelFlag: str | None = None
    timeoutSec: int | None = None
    notes: str | None = None
    enabled: bool | None = None


# --- tools CRUD (REQ EXT-1, EXT-2) ----------------------------------------------


@router.get("/list")
def get_tools():
    return {"tools": tools_store.list_tools(), "kinds": tools_store.TOOL_PRESETS}


@router.post("/list")
def create_tool(body: ToolIn):
    """Create a tool; kind presets fill executable defaults."""
    return tools_store.add_tool(
        body.name, body.kind, body.path, body.args, body.template,
        body.modelFlag, body.timeoutSec, body.notes)


@router.put("/list/{tid}")
def patch_tool(tid: str, body: ToolPatch):
    t = tools_store.update_tool(tid, body.model_dump())
    if not t:
        from fastapi import HTTPException
        raise HTTPException(404, f"Tool {tid!r} not found")
    return t


@router.delete("/list/{tid}")
def remove_tool(tid: str):
    tools_store.delete_tool(tid)
    return {"deleted": tid}


@router.post("/list/{tid}/test")
def test(tid: str):
    """Test one invocation (REQ EXT-2)."""
    return external_tools.test_tool(tid)


# --- tool models (REQ EXT-4) ------------------------------------------------------


@router.get("/list/{tid}/models")
def get_models(tid: str, q: str = ""):
    rows = tools_store.list_models(tid)
    if q:
        rows = [m for m in rows if q.lower() in m["id"].lower()]
    return rows


@router.post("/list/{tid}/models/refresh")
def refresh_models(tid: str):
    """Fetch models where the tool supports listing (opencode models)."""
    fetched = external_tools.list_tool_models(tid)
    models = tools_store.merge_models(tid, fetched, source="fetched")
    return {"fetched": len(fetched), "models": models}


@router.post("/list/{tid}/models")
def add_model(tid: str, body: ModelIn):
    m = tools_store.add_manual_model(tid, body.id)
    if not m:
        from fastapi import HTTPException
        raise HTTPException(422, "Invalid model id")
    return m


@router.delete("/list/{tid}/models/{mid:path}")
def remove_model(tid: str, mid: str):
    tools_store.delete_model(tid, mid)
    return {"deleted": mid}


@router.post("/list/{tid}/models/star")
def star_model(tid: str, body: ModelIn):
    """Star a model by id in the body — opencode-style ids contain slashes,
    which cannot ride in the path (a {mid} segment would not match)."""
    m = tools_store.toggle_star(tid, body.id)
    if not m:
        from fastapi import HTTPException
        raise HTTPException(404, f"Model {body.id!r} not found")
    return m


class ModelIn(Strict):
    id: str


# --- status -----------------------------------------------------------------------


@router.get("/status")
def get_status():
    return tools_store.status()
