"""Opt-in live integration tests for the app's external CLI tool path.

Run with `pnpm test:live-tools` on a machine with the CLIs authenticated.
These tests go through the real FastAPI tool configuration and generation
routes, use each CLI's actual subprocess and credentials, and never mock it.
"""
import os
import shutil
import tempfile
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient


pytestmark = [
    pytest.mark.phase5,
    pytest.mark.skipif(
        os.environ.get("MOTIONSTUDIO_LIVE_TOOL_TESTS") != "1",
        reason="set MOTIONSTUDIO_LIVE_TOOL_TESTS=1 to run authenticated CLI checks",
    ),
]

LIVE_TOOLS = [
    ("opencode", "opencode/deepseek-v4.1-flash-free"),
    ("codex", "gpt-6-luna"),
    ("antigravity", "gemini-helium-low"),
]
EXPECTED_REPLY = "MOTIONSTUDIO_LIVE_TOOL_OK"


def _tool_path(kind: str) -> str:
    override = os.environ.get(f"MOTIONSTUDIO_{kind.upper()}_PATH")
    if override:
        return override
    if kind == "antigravity":
        candidate = Path(os.environ.get("LOCALAPPDATA", "")) / "agy" / "bin" / "agy.exe"
        if candidate.is_file():
            return str(candidate)
    return shutil.which(kind) or shutil.which(f"{kind}.exe") or ""


@pytest.mark.parametrize(("kind", "model"), LIVE_TOOLS)
def test_live_cli_generation_uses_app_tool_backend(kind: str, model: str):
    path = _tool_path(kind)
    if not path:
        pytest.fail(f"{kind} CLI not found; set MOTIONSTUDIO_{kind.upper()}_PATH")

    with tempfile.TemporaryDirectory(prefix=f"motionstudio-live-{kind}-") as temp:
        root = Path(temp)
        from api import store

        with patch.object(store, "DATA", root), \
                patch.object(store, "DB", root / "settings.sqlite3"):
            import api.main as main

            with TestClient(main.app) as client:
                tool_args = "-c model_reasoning_effort=low" if kind == "codex" else ""
                created = client.post("/api/tools/list", json={
                    "name": f"Live {kind}",
                    "kind": kind,
                    "path": path,
                    "args": tool_args,
                    "timeoutSec": 240,
                })
                assert created.status_code == 200, created.text
                tool_id = created.json()["id"]

                if kind == "opencode":
                    refreshed = client.post(f"/api/tools/list/{tool_id}/models/refresh")
                    assert refreshed.status_code == 200, refreshed.text
                    model_ids = {row["id"] for row in refreshed.json()["models"]}
                    assert model in model_ids, f"OpenCode app model refresh omitted {model}: {sorted(model_ids)}"
                else:
                    added = client.post(f"/api/tools/list/{tool_id}/models", json={"id": model})
                    assert added.status_code == 200, added.text

                response = client.post("/api/ai/generate", json={
                    "stage": "scene",
                    "prompt": f"Reply with exactly this token and no other text: {EXPECTED_REPLY}",
                    "backend": "tool",
                    "toolId": tool_id,
                    "model": model,
                    "maxTokens": 64,
                })
                assert response.status_code == 200, response.text
                result = response.json()
                assert result["backend"] == "tool", result
                assert result["toolId"] == tool_id, result
                assert result["model"] == model, result
                assert EXPECTED_REPLY in result["text"], result["text"]
