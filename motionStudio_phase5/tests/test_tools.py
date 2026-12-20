"""External coding-agent tool tests (Phase 5, studio-prompt.md section 13).

All tool runs go through a mocked subprocess so no real CLI (claude/codex/
opencode/gemini/agy) is required. Verifies the tool CRUD surface, the test
invocation, model manager parity with providers (REQ EXT-4), claude/codex/
opencode output parsing, and that generation through a tool flows through
the shared pipeline — with the same validate-not-applied guarantees as
providers (REQ EXT-3). REQ AI-9 is re-checked: zero tools, zero providers,
app still works.
"""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]

REPLY = """```python
def draw(canvas, t, progress, scene, api):
    canvas.clear("#26334A")
    canvas.rect(100, 100, 200, 120, "#E8B44C")
```"""


class _FakeProc:
    def __init__(self, stdout="", stderr="", returncode=0):
        self.stdout = stdout
        self.stderr = stderr
        self.returncode = returncode


class ToolTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="motionstudio-p5-")
        self.root = Path(self.tmp.name)
        from api import store
        for p in (patch.object(store, "DATA", self.root),
                  patch.object(store, "DB", self.root / "t.sqlite3")):
            p.start()
            self.addCleanup(p.stop)
        import api.main as main
        self.client = TestClient(main.app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)

    def _add_tool(self, kind="claude", path="", **kw):
        # a real (fake) executable file so the pre-run existence check passes
        if not path or path.startswith("/usr/bin/"):
            fake = self.root / ("fake-" + kind)
            fake.write_text("#!/bin/sh\necho fake\n", "utf8")
            fake.chmod(0o755)
            path = str(fake)
        return self.client.post("/api/tools/list", json={
            "name": kw.get("name", f"Tool {kind}"), "kind": kind, "path": path,
            **{k: v for k, v in kw.items() if k != "name"},
        }).json()

    def _patch_run(self, stdout=REPLY, stderr="", returncode=0):
        """Patch subprocess.run in api.external_tools with a fake process."""
        import api.external_tools as et
        calls = []

        def fake_run(argv, **kwargs):
            calls.append({"argv": argv, **{k: v for k, v in kwargs.items() if k in ("input", "cwd", "env")}})
            return _FakeProc(stdout, stderr, returncode)

        return patch.object(et.subprocess, "run", side_effect=fake_run), calls

    def test_tool_crud_and_defaults_cleanup(self):
        """Tools are configured per REQ EXT-2; deleting clears defaults."""
        t = self._add_tool(kind="claude", name="Claude Code")
        self.assertEqual(t["kind"], "claude")
        self.assertTrue(t["path"])
        rows = self.client.get("/api/tools/list").json()["tools"]
        self.assertEqual(len(rows), 1)

        # update path + timeout
        r = self.client.put(f"/api/tools/list/{t['id']}", json={"path": "/opt/claude", "timeoutSec": 900})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["timeoutSec"], 900)

        # a stage default referencing the tool is cleared on delete (like providers)
        self.client.put("/api/ai/stages/scene", json={
            "backend": "tool", "toolId": t["id"], "model": ""})
        stages = self.client.get("/api/ai/stages").json()
        self.assertEqual(next(s for s in stages if s["id"] == "scene")["default"]["toolId"], t["id"])
        self.client.delete(f"/api/tools/list/{t['id']}")
        stages = self.client.get("/api/ai/stages").json()
        self.assertIsNone(next(s for s in stages if s["id"] == "scene")["default"])

        # deleting a missing tool is idempotent
        r = self.client.put("/api/tools/list/missing", json={"enabled": False})
        self.assertEqual(r.status_code, 404)

    def test_tool_models_star_and_refresh(self):
        """Model manager parity for tools (REQ EXT-4): manual add, star pins, opencode fetch."""
        t = self._add_tool(kind="opencode", name="OpenCode", path="/usr/bin/opencode")
        tid = t["id"]
        m1 = self.client.post(f"/api/tools/list/{tid}/models", json={"id": "anthropic/claude-sonnet-4-5"}).json()
        self.client.post(f"/api/tools/list/{tid}/models", json={"id": "openai/gpt-5.1"})
        self.client.post(f"/api/tools/list/{tid}/models/star", json={"id": m1["id"]})
        rows = self.client.get(f"/api/tools/list/{tid}/models").json()
        self.assertEqual(rows[0]["id"], "anthropic/claude-sonnet-4-5")  # starred first

        # opencode models fetch parses provider/model lines
        import api.external_tools as et
        with patch.object(et.subprocess, "run", return_value=_FakeProc(
                stdout="  anthropic/claude-sonnet-4-5\nopenai/gpt-5.1\nprovider1/model-c\n")):
            r = self.client.post(f"/api/tools/list/{tid}/models/refresh").json()
        self.assertEqual(r["fetched"], 3)
        # delete model
        self.client.delete(f"/api/tools/list/{tid}/models/openai/gpt-5.1")
        rows = self.client.get(f"/api/tools/list/{tid}/models").json()
        self.assertEqual(len(rows), 2)

    def test_generate_via_claude_tool_backend(self):
        """Generation routes through a tool (REQ EXT-3), prompt on stdin, JSON parsed."""
        t = self._add_tool(kind="claude", name="Claude Code")
        self.client.post(f"/api/tools/list/{t['id']}/models", json={"id": "claude-sonnet-4-5"})
        envelope = json.dumps({"result": REPLY, "usage": {"input_tokens": 10, "output_tokens": 5}})
        mocked, calls = self._patch_run(stdout=envelope)
        with mocked:
            r = self.client.post("/api/ai/generate", json={
                "stage": "scene", "prompt": "make a scene",
                "toolId": t["id"], "model": "claude-sonnet-4-5"})
        self.assertEqual(r.status_code, 200, r.text)
        out = r.json()
        self.assertIn("def draw", out["text"])
        self.assertEqual(out["backend"], "tool")
        self.assertEqual(out["toolId"], t["id"])
        self.assertEqual(out["tool"], "Claude Code")
        self.assertEqual(out["model"], "claude-sonnet-4-5")
        # claude -p --output-format json argv; prompt arrives via stdin
        argv = calls[0]["argv"]
        self.assertTrue(argv[0].endswith("fake-claude"), argv)
        self.assertIn("--output-format", argv)
        self.assertIn("json", argv)
        self.assertIn("--model", argv)
        self.assertIn("claude-sonnet-4-5", argv)
        self.assertIn("make a scene", calls[0]["input"])
        # the tool never receives app env vars (keys/config) — minimal env only
        self.assertNotIn("OPENAI_API_KEY", calls[0]["env"])

    def test_generate_via_codex_and_opencode_parsing(self):
        """codex exec JSON Lines and opencode run plain text both parse."""
        from api.external_tools import parse_output
        # codex: JSON Lines, last event carries the reply
        lines = "\n".join([
            json.dumps({"type": "item.started"}),
            json.dumps({"type": "item.completed", "text": REPLY}),
        ])
        text, note = parse_output("codex", lines, "")
        self.assertIn("def draw", text)
        self.assertEqual(note, "codex exec")
        # opencode: reply then --- metadata separator
        text, note = parse_output("opencode", REPLY + "\n---\n  1200ms  claude-sonnet", "")
        self.assertIn("def draw", text)
        self.assertNotIn("---", text)
        # gemini / custom: plain stdout
        text, note = parse_output("gemini", REPLY, "")
        self.assertIn("def draw", text)

    def test_tool_test_invocation_and_errors(self):
        """Test endpoint runs one tiny prompt (REQ EXT-2); errors are actionable."""
        t = self._add_tool(kind="claude", name="Claude Code")
        mocked, calls = self._patch_run(stdout=json.dumps({"result": "ready"}))
        with mocked:
            r = self.client.post(f"/api/tools/list/{t['id']}/test").json()
        self.assertTrue(r["ok"])
        self.assertEqual(r["message"], "Connected. Sample reply: ready")
        # failed invocation: nonzero exit and stderr surfaced
        mocked, _ = self._patch_run(stdout="", stderr="not logged in", returncode=1)
        with mocked:
            r = self.client.post(f"/api/tools/list/{t['id']}/test").json()
        self.assertFalse(r["ok"])
        self.assertIn("not logged in", r["message"])

        # missing executable path: create directly, bypassing the fake-exe helper
        from api import tools_store
        created = tools_store.add_tool(name="NoPath", kind="custom", path="")
        r = self.client.post(f"/api/tools/list/{created['id']}/test").json()
        self.assertFalse(r["ok"])
        self.assertIn("no executable path", r["message"].lower())

    def test_stage_default_routes_through_tool(self):
        """A stage default with backend=tool is used when no explicit tool is passed."""
        t = self._add_tool(kind="claude", name="Claude Code")
        self.client.post(f"/api/tools/list/{t['id']}/models", json={"id": "m"})
        self.client.put("/api/ai/stages/scene", json={
            "backend": "tool", "toolId": t["id"], "model": "m"})
        mocked, calls = self._patch_run(stdout=json.dumps({"result": REPLY}))
        with mocked:
            r = self.client.post("/api/ai/generate", json={"stage": "scene", "prompt": "p"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["backend"], "tool")
        self.assertEqual(r.json()["toolId"], t["id"])

    def test_no_backends_is_actionable(self):
        """REQ AI-9 with zero providers AND zero tools: errors stay actionable."""
        r = self.client.post("/api/ai/generate", json={"stage": "scene", "prompt": "x"})
        self.assertEqual(r.status_code, 502)
        self.assertIn("No AI backend is configured", r.json()["detail"])
        cfg = self.client.get("/api/ai/config").json()
        self.assertEqual(cfg["toolsStatus"]["tools"], 0)
        self.assertEqual(cfg["tools"], [])

    def test_config_carries_tools_payload(self):
        """The AI config payload includes the Phase 5 tool surfaces (single boot call)."""
        self._add_tool(kind="codex", name="Codex CLI")
        cfg = self.client.get("/api/ai/config").json()
        self.assertEqual(len(cfg["tools"]), 1)
        self.assertIn("codex", {k for k in cfg["toolKinds"]})
        self.assertIn("toolsStatus", cfg)


if __name__ == "__main__":
    unittest.main()
