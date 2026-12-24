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

    def test_global_default_routes_through_tool(self):
        """The global default can also be a tool (backend=tool, toolId set)."""
        t = self._add_tool(kind="codex", name="Codex CLI")
        self.client.post(f"/api/tools/list/{t['id']}/models", json={"id": "m"})
        self.client.put("/api/ai/default", json={
            "backend": "tool", "toolId": t["id"], "model": "m"})
        mocked, calls = self._patch_run(
            stdout="\n".join([json.dumps({"type": "item.completed", "text": REPLY})]))
        with mocked:
            r = self.client.post("/api/ai/generate", json={"stage": "style", "prompt": "p"})
        self.assertEqual(r.status_code, 200, r.text)
        out = r.json()
        self.assertEqual(out["backend"], "tool")
        self.assertEqual(out["toolId"], t["id"])
        self.assertEqual(out["model"], "m")
        # codex exec argv: prompt on stdin, model after -m
        argv = calls[0]["argv"]
        self.assertIn("exec", argv)
        self.assertIn("-m", argv)
        self.assertIn("m", argv)

    def test_dialogue_generation_routes_through_tool(self):
        """Dialogue can be generated through a tool (REQ EXT-3 everywhere AI is used)."""
        t = self._add_tool(kind="claude", name="Claude Code")
        self.client.post(f"/api/tools/list/{t['id']}/models", json={"id": "m"})
        project = {
            "name": "Test video", "characters": [{"name": "Ada"}],
            "scenes": [{"id": "sc1", "name": "Opening", "duration": 12,
                        "caption": "A calm morning", "dialogue": []}],
        }
        reply = json.dumps({"result": json.dumps([
            {"speaker": "Ada", "text": "Good morning.", "direction": "warm", "start": 0.5},
        ])})
        mocked, calls = self._patch_run(stdout=reply)
        with mocked:
            r = self.client.post("/api/ai/dialogue", json={
                "project": project, "sceneId": "sc1", "toolId": t["id"], "model": "m"})
        self.assertEqual(r.status_code, 200, r.text)
        out = r.json()
        self.assertEqual(out["backend"], "tool")
        self.assertEqual(out["toolId"], t["id"])
        self.assertEqual(len(out["lines"]), 1)
        self.assertEqual(out["lines"][0]["speaker"], "Ada")
        self.assertEqual(out["error"], "")
        # the dialogue prompt reached the tool on stdin
        self.assertIn("Good morning", json.dumps(out))  # parsed from the tool reply
        self.assertIn("Ada", calls[0]["input"])

    def test_custom_tool_prompt_placeholder_argv(self):
        """A custom tool with a {prompt} template substitutes the prompt inline."""
        t = self._add_tool(kind="custom", name="My wrapper",
                           template="mytool --prompt {prompt}")
        # patch the argv exe so the existence check passes: template's first token is used
        from api import tools_store
        tools_store.update_tool(t["id"], {"path": str(self.root / "fake-custom"),
                                          "template": str(self.root / "fake-custom") + " --prompt {prompt}"})
        (self.root / "fake-custom").write_text("#!/bin/sh\necho fake\n", "utf8")
        (self.root / "fake-custom").chmod(0o755)
        mocked, calls = self._patch_run(stdout=REPLY)
        with mocked:
            r = self.client.post("/api/ai/generate", json={
                "stage": "scene", "prompt": "INLINE PROMPT", "toolId": t["id"]})
        self.assertEqual(r.status_code, 200, r.text)
        argv = calls[0]["argv"]
        # {prompt} substituted in place, not appended, and NOT sent on stdin
        self.assertIn("--prompt", argv)
        self.assertIn("INLINE PROMPT", argv)
        self.assertIsNone(calls[0].get("input"))

    def test_extra_args_and_quoted_tokens(self):
        """User "extra arguments" ride after preset flags for ALL tool kinds and
        quoted segments split like a shell (quotes stripped, spaces kept)."""
        t = self._add_tool(kind="claude", name="Claude Code",
                           args='--strict --config "my config.json"')
        mocked, calls = self._patch_run(stdout=json.dumps({"result": REPLY}))
        with mocked:
            self.client.post("/api/ai/generate", json={
                "stage": "scene", "prompt": "p", "toolId": t["id"]})
        argv = calls[0]["argv"]
        # preset base args first, then user extras, then the model flag
        base = argv.index("--output-format")
        self.assertLess(base, argv.index("--strict"))
        self.assertIn("my config.json", argv)          # shlex: quotes stripped
        self.assertNotIn('"my config.json"', argv)      # not kept literally

    def test_run_checks_actual_template_exe(self):
        """With a custom full-template command, the existence check tests the
        template's first token (argv[0]), not the (possibly unrelated) path."""
        from api import tools_store
        from api.external_tools import run_tool
        doc = tools_store.add_tool(name="Ghost", kind="custom", path="/definitely/real",
                                   template="/definitely/not/installed --x")
        with self.assertRaises(RuntimeError) as ctx:
            run_tool(doc, "hi", "")
        self.assertIn("/definitely/not/installed", str(ctx.exception))

    def test_disabled_tool_and_timeout_errors(self):
        """Disabled tools and timeouts surface actionable errors (502, not a crash)."""
        t = self._add_tool(kind="claude", name="Claude Code")
        self.client.put(f"/api/tools/list/{t['id']}", json={"enabled": False})
        r = self.client.post("/api/ai/generate", json={
            "stage": "scene", "prompt": "x", "toolId": t["id"]})
        self.assertEqual(r.status_code, 502)
        self.assertIn("disabled", r.json()["detail"])

        t2 = self._add_tool(kind="claude", name="Slow claude")
        import api.external_tools as et
        def slow_run(argv, **kwargs):
            raise et.subprocess.TimeoutExpired(argv, 15)
        with patch.object(et.subprocess, "run", side_effect=slow_run):
            r = self.client.post("/api/ai/generate", json={
                "stage": "scene", "prompt": "x", "toolId": t2["id"]})
        self.assertEqual(r.status_code, 502)
        self.assertIn("timed out", r.json()["detail"])

    def test_model_listing_honors_timeout_and_capability(self):
        """Model refresh only shells out for tools that can list; timeouts honored."""
        t = self._add_tool(kind="claude", name="Claude Code")  # claude: listModels False
        r = self.client.post(f"/api/tools/list/{t['id']}/models/refresh").json()
        self.assertEqual(r["fetched"], 0)  # claude cannot list — no run at all

        t2 = self._add_tool(kind="opencode", name="OpenCode", path="/usr/bin/opencode")
        import api.external_tools as et
        with patch.object(et.subprocess, "run", return_value=_FakeProc(
                stdout="anthropic/claude-sonnet-4-5\n", returncode=0)) as run_mock:
            r = self.client.post(f"/api/tools/list/{t2['id']}/models/refresh").json()
        self.assertEqual(r["fetched"], 1)
        # the listing run used the opencode models command
        argv = run_mock.call_args[0][0]
        self.assertEqual(argv[-1], "models")
        self.assertEqual(run_mock.call_args.kwargs["cwd"], ROOT)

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

    def test_codex_real_jsonl_and_error_handling(self):
        """Real codex exec JSONL events extract item.text and surface turn.failed errors."""
        from api.external_tools import parse_output
        ok_lines = "\n".join([
            json.dumps({"type": "thread.started", "thread_id": "t1"}),
            json.dumps({"type": "item.completed", "item": {"type": "agent_message", "text": "ready"}}),
            json.dumps({"type": "turn.completed", "usage": {"input_tokens": 12, "output_tokens": 4}}),
        ])
        text, note = parse_output("codex", ok_lines, "")
        self.assertEqual(text, "ready")
        self.assertIn("12", note)

        err_lines = "\n".join([
            json.dumps({"type": "error", "message": "You hit your usage limit"}),
            json.dumps({"type": "turn.failed", "error": {"message": "You hit your usage limit"}}),
        ])
        with self.assertRaises(RuntimeError) as ctx:
            parse_output("codex", err_lines, "")
        self.assertIn("usage limit", str(ctx.exception))

    def test_antigravity_and_opencode_json_parsing(self):
        """Antigravity JSON envelope and OpenCode --format json NDJSON both parse."""
        from api.external_tools import parse_output, _parse_agy_model_lines
        agy_out = json.dumps({"status": "SUCCESS", "response": "ready\n", "usage": {"input_tokens": 50, "output_tokens": 2}})
        text, note = parse_output("antigravity", agy_out, "")
        self.assertEqual(text.strip(), "ready")
        self.assertIn("antigravity", note)

        agy_models = _parse_agy_model_lines("Fetching available models...\ngemini-helium-high\tGemini Helium (High)\ngemini-4-hydrogen-low\tGemini Hydrogen (Low)\n")
        self.assertEqual(len(agy_models), 2)
        self.assertEqual(agy_models[0]["id"], "gemini-helium-high")
        self.assertEqual(agy_models[0]["label"], "Gemini Helium (High)")

        oc_ndjson = "\n".join([
            json.dumps({"type": "step_start", "sessionID": "s1"}),
            json.dumps({"type": "text", "part": {"type": "text", "text": "rea"}}),
            json.dumps({"type": "text", "part": {"type": "text", "text": "dy"}}),
        ])
        text, note = parse_output("opencode", oc_ndjson, "")
        self.assertEqual(text, "ready")
        self.assertEqual(note, "opencode run")

    def test_detect_and_auto_setup_endpoints(self):
        """GET /api/tools/detect and POST /api/tools/auto-setup work cleanly."""
        r = self.client.get("/api/tools/detect")
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertIn("detected", body)
        kinds = {d["kind"] for d in body["detected"]}
        self.assertTrue({"opencode", "codex", "antigravity"}.issubset(kinds))

        import api.external_tools as et
        fake_det = [{
            "kind": "antigravity", "label": "Antigravity (agy)", "installed": True,
            "path": str(self.root / "fake-agy"), "version": "1.6.1", "listModels": True,
            "authDetected": True, "authNote": "ok", "configured": False,
            "toolId": "", "toolName": "", "modelCount": 0, "needsRepair": False, "lastTest": None,
        }]
        with patch.object(et, "detect_installed_tools", return_value=fake_det), \
             patch.object(et, "list_tool_models_detailed", return_value=[{"id": "gemini-helium-low", "label": "Gemini Helium (Low)"}]):
            res = self.client.post("/api/tools/auto-setup", json={"refreshModels": True})
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(len(data["configured"]), 1)
        tid = data["configured"][0]["id"]
        models = self.client.get(f"/api/tools/list/{tid}/models?q=helium").json()
        self.assertEqual(len(models), 1)
        self.assertEqual(models[0]["label"], "Gemini Helium (Low)")

    def test_provider_star_model_post_and_slash_ids(self):
        """Provider model starring supports POST body and slash-containing IDs."""
        p = self.client.post("/api/ai/providers", json={
            "name": "OpenRouter", "kind": "custom", "baseUrl": "https://openrouter.ai/api/v1", "apiKey": "k",
        }).json()
        pid = p["id"]
        self.client.post(f"/api/ai/providers/{pid}/models", json={"id": "anthropic/claude-sonnet-4"})
        r = self.client.post(f"/api/ai/providers/{pid}/models/star", json={"id": "anthropic/claude-sonnet-4"})
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()["starred"])
        d = self.client.delete(f"/api/ai/providers/{pid}/models/anthropic/claude-sonnet-4")
        self.assertEqual(d.status_code, 200)


if __name__ == "__main__":
    unittest.main()
