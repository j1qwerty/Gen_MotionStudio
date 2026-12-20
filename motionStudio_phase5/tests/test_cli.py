"""Phase 4 tests: standalone preview routes + generation CLI commands.

The CLI commands run against a patched `_request` that routes through the
in-process TestClient (REQ CLI-4: the CLI never touches SQLite directly —
here it exercises the same HTTP surface). The AI provider is mocked with a
local function so the full generate → validate → diff → apply path is covered.
"""
import argparse
import importlib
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


class Phase4Tests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="motionstudio-p4-")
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

        # route CLI HTTP calls through the TestClient
        from api import cli as cli_mod, cli_ext
        self.cli_ext = cli_ext

        def fake_request(method, path, *, base="", **kwargs):
            r = self.client.request(
                method, path,
                json=kwargs.get("json"),
                files=kwargs.get("files"),
            )
            r.raise_for_status = lambda: None

            class R:
                status_code = r.status_code
                text = r.text
                content = r.content
                is_error = r.status_code >= 400

                def json(self):
                    if r.status_code >= 400:
                        raise RuntimeError(f"{method} {path} failed: {r.text[:200]}")
                    return r.json()

            return R()

        for mod in (cli_mod, cli_ext):
            self.enterContext(patch.object(mod, "_request", fake_request))

        # a mock provider that always replies with a valid program
        from api import ai as ai_module
        self.enterContext(patch.object(ai_module, "chat", lambda *a, **kw: (REPLY, {})))
        self.pid = self.client.post("/api/ai/providers", json={
            "name": "Mock", "kind": "custom", "baseUrl": "http://127.0.0.1:9999/v1"}).json()["id"]
        self.client.post(f"/api/ai/providers/{self.pid}/models", json={"id": "mock-1"})

    def _run(self, *argv):
        from api import cli as cli_mod
        return cli_mod.main(["--url", "http://test"] + list(argv))

    # ---------------------------------------------------------------- preview

    def test_preview_routes(self):
        """Element, scene, project, and sound preview payloads (REQ CLI-3)."""
        el = self.client.get("/api/elements?kind=style").json()
        self.assertTrue(el, "built-in styles seeded")
        r = self.client.get(f"/api/preview/element/{el[0]['id']}").json()
        self.assertEqual(r["element"]["id"], el[0]["id"])
        self.assertIn("rows", r)

        sound = self.client.get("/api/elements?kind=sound").json()
        wav = self.client.get(f"/api/preview/sound/{sound[0]['id']}")
        self.assertEqual(wav.status_code, 200)
        self.assertEqual(wav.headers["content-type"], "audio/wav")
        self.assertGreater(len(wav.content), 1000)

        projects = self.client.get("/api/projects").json()
        self.assertTrue(projects)
        pid = projects[0]["id"]
        sid = projects[0]["scenes"][0]["id"]
        r = self.client.get(f"/api/preview/scene/{pid}/{sid}").json()
        self.assertEqual(r["scene"]["id"], sid)
        r = self.client.get(f"/api/preview/project/{pid}").json()
        self.assertEqual(r["project"]["id"], pid)
        self.assertEqual(len(r["scenes"]), len(projects[0]["scenes"]))

        self.assertEqual(self.client.get("/api/preview/element/nope").status_code, 404)

    def test_job_status_route(self):
        jobs = self.client.get("/api/jobs").json()
        if jobs:
            r = self.client.get(f"/api/jobs/{jobs[0]['id']}")
            self.assertEqual(r.status_code, 200)
            self.assertNotIn("project", r.json())  # slim record, no full project
        self.assertEqual(self.client.get("/api/jobs/missing").status_code, 404)

    # ---------------------------------------------------------------- CLI

    def test_element_commands_and_preview_links(self):
        """`element` CRUD + preview link output (REQ CLI-2)."""
        code_file = self.root / "code.py"
        code_file.write_text(REPLY.replace("```", "").strip(), "utf-8")
        rc = self._run("element", "new", "--kind", "effect", "--name", "CLI Effect",
                       "--code-file", str(code_file), "--tags", "cli,test")
        self.assertEqual(rc, 0)
        rc = self._run("element", "list", "--kind", "effect")
        self.assertEqual(rc, 0)
        rows = self.client.get("/api/elements?kind=effect").json()
        mine = [r for r in rows if r["name"] == "CLI Effect"]
        self.assertEqual(len(mine), 1)
        eid = mine[0]["id"]
        rc = self._run("element", "code", eid, "--file", str(code_file))
        self.assertEqual(rc, 0)
        rc = self._run("element", "prompt", eid)
        self.assertEqual(rc, 0)
        rc = self._run("element", "versions", eid)
        self.assertEqual(rc, 0)
        rc = self._run("element", "preview", eid)
        self.assertEqual(rc, 0)
        rc = self._run("preview-link", "--element", eid)
        self.assertEqual(rc, 0)

    def test_ai_status_and_generate_element(self):
        """`ai status` + `generate --element --apply` end to end (REQ CLI-1)."""
        self.assertEqual(self._run("ai", "status"), 0)
        el = [e for e in self.client.get("/api/elements?kind=character").json()]
        target = el[0]
        before_version = target["version"]
        rc = self._run("generate", "--element", target["id"],
                       "--instructions", "softer entrance", "--apply")
        self.assertEqual(rc, 0)
        after = self.client.get(f"/api/elements/{target['id']}").json()["element"]
        self.assertEqual(after["version"], before_version + 1)  # new version saved
        self.assertIn("canvas.clear", after["code"])  # the mock reply was applied

    def test_generate_scene_dry_run_and_apply(self):
        projects = self.client.get("/api/projects").json()
        pid = projects[0]["id"]
        sid = projects[0]["scenes"][0]["id"]
        rc = self._run("generate", "--project", pid, "--scene-id", sid)
        self.assertEqual(rc, 0)  # dry run
        rc = self._run("generate", "--project", pid, "--scene-id", sid, "--apply")
        self.assertEqual(rc, 0)
        doc = self.client.get(f"/api/projects/{pid}").json()
        scene = next(s for s in doc["scenes"] if s["id"] == sid)
        self.assertIn("canvas.clear", scene["code"])  # scene program applied

    def test_new_project_and_fullflow(self):
        """Whole-project flows: one-go (REQ CLI-1) + preview links (CLI-2)."""
        self.assertEqual(self._run("new-project", "CLI Blank", "--scenes", "2"), 0)
        spec = self.root / "spec.json"
        spec.write_text(json.dumps({
            "name": "Spec Project", "id": "spec_project", "width": 320, "height": 180,
            "fps": 10, "scenes": [{"name": "A", "duration": 1}, {"name": "B", "duration": 1}],
            "generate": True, "render": False,
        }), "utf-8")
        rc = self._run("fullflow", str(spec))
        self.assertEqual(rc, 0)
        doc = self.client.get("/api/projects/spec_project").json()
        self.assertEqual(len(doc["scenes"]), 2)
        for s in doc["scenes"]:
            self.assertIn("canvas.clear", s["code"])  # generated + applied
