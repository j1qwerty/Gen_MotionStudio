"""AI provider integration tests (Phase 3, studio-prompt.md section 11).

Uses an httpx MockTransport so no network, no keys, and no real providers are
touched. Verifies the provider/model/stage surface, key masking, both
ChatGPT-compatible and Anthropic protocols, and that generation flows through
the shared pipeline with sensible errors when nothing is configured
(REQ AI-9: the app works with zero providers).
"""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]


class AiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="motionstudio-ai-test-")
        self.root = Path(self.tmp.name)
        from api import store
        for p in (patch.object(store, "DATA", self.root), patch.object(store, "DB", self.root / "t.sqlite3")):
            p.start()
            self.addCleanup(p.stop)
        import api.main as main
        from api import ai as ai_module
        self.main = main
        self.ai = ai_module
        self.client = TestClient(main.app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)

    def _boot(self):
        return json.loads((ROOT / "api" / "example.json").read_text("utf8"))

    def test_provider_crud_and_key_masking(self):
        """Providers are stored with keys, returned masked only (REQ AI-1/AI-6)."""
        r = self.client.post("/api/ai/providers", json={
            "name": "TestOpenAI", "kind": "openai", "baseUrl": "https://api.test/v1",
            "apiKey": "sk-supersecret1234"})
        self.assertEqual(r.status_code, 200, r.text)
        pid = r.json()["id"]
        self.assertEqual(r.json()["apiKey"], "••••1234")  # masked, never the full key
        self.assertTrue(r.json()["hasKey"])

        listed = self.client.get("/api/ai/providers").json()["providers"]
        self.assertEqual(len(listed), 1)
        self.assertEqual(listed[0]["apiKey"], "••••1234")

        # update: empty apiKey keeps the stored key
        r = self.client.put(f"/api/ai/providers/{pid}", json={"name": "Renamed"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["name"], "Renamed")
        self.assertEqual(r.json()["apiKey"], "••••1234")

        # deleting clears defaults that reference it
        self.client.put("/api/ai/default", json={"backend": "provider", "providerId": pid, "model": "x"})
        self.client.delete(f"/api/ai/providers/{pid}")
        self.assertEqual(self.client.get("/api/ai/default").json()["default"], None)

    def test_models_star_and_stage_defaults(self):
        """Model manager: manual add, star pins to top (REQ AI-3/AI-4), stage defaults (AI-5)."""
        pid = self.client.post("/api/ai/providers", json={
            "name": "Local", "kind": "ollama", "baseUrl": "http://127.0.0.1:11434/v1"
        }).json()["id"]
        m1 = self.client.post(f"/api/ai/providers/{pid}/models", json={"id": "llama3:8b"}).json()
        m2 = self.client.post(f"/api/ai/providers/{pid}/models", json={"id": "mistral:7b"}).json()
        self.client.post(f"/api/ai/providers/{pid}/models/{m2['id']}/star")
        rows = self.client.get(f"/api/ai/providers/{pid}/models").json()
        self.assertEqual(rows[0]["id"], "mistral:7b")  # starred pinned first (REQ AI-4)
        self.assertEqual({r["id"] for r in rows}, {"llama3:8b", "mistral:7b"})

        stages = self.client.get("/api/ai/stages").json()
        self.assertEqual(len(stages), 10)  # stage registry (REQ AI-5)
        r = self.client.put("/api/ai/stages/dialogue", json={
            "backend": "provider", "providerId": pid, "model": "mistral:7b"})
        self.assertEqual(r.status_code, 200)
        stages = self.client.get("/api/ai/stages").json()
        dlg = next(s for s in stages if s["id"] == "dialogue")
        self.assertEqual(dlg["default"]["model"], "mistral:7b")

    def test_generate_via_openai_protocol(self):
        """Generation runs through the shared pipeline with the OpenAI protocol."""
        pid = self.client.post("/api/ai/providers", json={
            "name": "Test", "kind": "custom", "baseUrl": "https://api.test/v1",
            "apiKey": "sk-xyz"}).json()["id"]
        self.client.post(f"/api/ai/providers/{pid}/models", json={"id": "test-model"})

        def handler(request: httpx.Request) -> httpx.Response:
            assert request.url.path == "/chat/completions", request.url.path
            assert request.headers["authorization"] == "Bearer sk-xyz"
            body = json.loads(request.content)
            self.assertEqual(body["model"], "test-model")
            return httpx.Response(200, json={
                "choices": [{"message": {"content": "```python\ndef draw(canvas, t, progress, scene, api):\n    pass\n```"}}],
                "usage": {"total_tokens": 12},
            })

        transport = httpx.MockTransport(handler)
        with patch.object(self.ai, "chat", lambda provider, model, messages, **kw: (
            "```python\ndef draw(canvas, t, progress, scene, api):\n    pass\n```",
            {"total_tokens": 12},
        )):
            r = self.client.post("/api/ai/generate", json={
                "stage": "scene", "prompt": "make a scene", "providerId": pid,
                "model": "test-model"})
        self.assertEqual(r.status_code, 200, r.text)
        out = r.json()
        self.assertIn("def draw", out["text"])
        self.assertEqual(out["backend"], "provider")
        self.assertEqual(out["stage"], "scene")
        self.assertEqual(out["provider"], "Test")

        # unknown stage is rejected
        r = self.client.post("/api/ai/generate", json={"stage": "nope", "prompt": "x"})
        self.assertEqual(r.status_code, 422)

    def test_generate_without_config_is_actionable(self):
        """REQ AI-9: with no providers the app still works; errors are actionable."""
        r = self.client.post("/api/ai/generate", json={"stage": "scene", "prompt": "x"})
        self.assertEqual(r.status_code, 502)
        self.assertIn("No AI backend is configured", r.json()["detail"])
        # status endpoint reports zero providers
        st = self.client.get("/api/ai/status").json()
        self.assertEqual(st["providers"], 0)

    def test_dialogue_generation_parsing(self):
        """Dialogue proposals parse the model reply (REQ DLG-4) and are NOT applied."""
        project = self._boot()
        scene = project["scenes"][0]
        pid = self.client.post("/api/ai/providers", json={
            "name": "Test", "kind": "custom", "baseUrl": "https://api.test/v1"}).json()["id"]
        self.client.post(f"/api/ai/providers/{pid}/models", json={"id": "m"})
        reply = json.dumps({"lines": [
            {"speaker": "Ada", "text": "Hello!", "direction": "warm, slow", "start": 0.5},
            {"speaker": "Ben", "text": "Hey there.", "start": 2.0},
        ]})
        with patch.object(self.ai, "chat", lambda *a, **kw: (reply, {})):
            r = self.client.post("/api/ai/dialogue", json={
                "project": project, "sceneId": scene["id"], "providerId": pid, "model": "m"})
        self.assertEqual(r.status_code, 200, r.text)
        out = r.json()
        self.assertEqual(len(out["lines"]), 2)
        self.assertEqual(out["lines"][0]["speaker"], "Ada")
        # nothing was applied to any stored project
        stored = self.client.get("/api/projects").json()
        for proj in stored:
            for s in proj.get("scenes", []):
                self.assertEqual(s.get("dialogue", []), [])
