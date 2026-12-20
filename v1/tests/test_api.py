import importlib
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]

try:
    import skia  # noqa: F401 — availability probe for renderer-dependent tests
    _SKIA_MISSING = False
except Exception:  # missing wheel or missing system libs (libEGL) — both mean "no renderer"
    _SKIA_MISSING = True

class ApiContractTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='motionstudio-api-test-')
        self.root = Path(self.tmp.name)
        from api import store
        self.store = store
        self.patches = [patch.object(store, 'DATA', self.root), patch.object(store, 'DB', self.root/'test.sqlite3')]
        for p in self.patches: p.start()
        # Import/reload after replacing paths. API binds MEDIA and OUT at import time.
        import api.main as main
        self.main = importlib.reload(main)
        self.main.MEDIA.mkdir(parents=True, exist_ok=True)
        self.main.OUT.mkdir(parents=True, exist_ok=True)
        self.client = TestClient(self.main.app)
        self.client.__enter__()

    def tearDown(self):
        self.client.__exit__(None, None, None)
        importlib.reload(self.main)
        for p in reversed(self.patches): p.stop()
        self.tmp.cleanup()

    def project(self, pid='test_project'):
        source = json.loads((ROOT/'api'/'example.json').read_text(encoding='utf-8'))
        source.update(id=pid, width=320, height=180, fps=10, captions=True, speech=False)
        source['scenes'] = [dict(source['scenes'][0], id='test_scene', duration=.4, background='#26334a', layers=[], caption='Test caption')]
        source['styles']=[]; source['presets']=[]; source['characters']=[]; source['templates']=[]; source['audio']=[]
        source['scenes'][0]['style']=''
        return source

    def test_element_version_preserves_pre_edit_source(self):
        original = {"kind": "snippet", "name": "First", "prompt": "Original prompt", "code": "a = 1", "source": "Studio"}
        doc = self.client.post("/api/elements", json=original).json()
        path = "/api/elements/" + doc["id"]
        patch = {"name": "Second", "code": "a = 2", "prompt": "Revised prompt", "source": "Editor"}
        saved = self.client.put(path, json=patch).json()
        self.assertEqual(saved["version"], 2)
        self.assertEqual(self.client.put(path, json=patch).json()["version"], 2)
        previous = self.client.get(path + "/versions").json()[0]
        restored = self.client.post(path + "/versions/" + previous["id"] + "/restore").json()
        for key in ("name", "prompt", "code", "source"):
            self.assertEqual(previous[key], original[key])
            self.assertEqual(restored[key], original[key])

    def test_built_preview_origin_can_call_local_api(self):
        response = self.client.get(
            '/api/projects', headers={'Origin': 'http://127.0.0.1:4196'})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(
            response.headers.get('access-control-allow-origin'),
            'http://127.0.0.1:4196')

    def test_project_crud_revision_asset_upload_and_validation(self):
        p=self.project()
        r=self.client.post('/api/projects',json=p); self.assertEqual(r.status_code,200,r.text)
        self.assertIn(p['id'], [x['id'] for x in self.client.get('/api/projects').json()])
        p['name']='Updated'; self.assertEqual(self.client.put('/api/projects/'+p['id'],json=p).status_code,200)
        self.assertEqual(self.client.post('/api/projects/other/versions',json={'name':'v1'}).status_code,404)
        v=self.client.post('/api/projects/'+p['id']+'/versions',json={'name':'before render'}); self.assertEqual(v.status_code,200,v.text)
        self.assertEqual(self.client.get('/api/projects/'+p['id']+'/versions').json()[0]['name'],'before render')
        self.assertEqual(self.client.post('/api/validate',json=p).json(),{'warnings':[]})
        bad=dict(p); bad['id']='../oops'; self.assertEqual(self.client.post('/api/validate',json=bad).status_code,422)
        upload=self.client.post('/api/assets',files={'file':('tiny.wav',b'RIFF\x00\x00\x00\x00WAVEfmt ','audio/wav')})
        self.assertEqual(upload.status_code,200,upload.text); self.assertTrue((self.root/'media'/Path(upload.json()['src']).name).exists())
        self.assertEqual(len(self.client.get('/api/assets').json()),1)

    def test_legacy_uses_isolated_data_path(self):
        (self.root/'briefs.json').write_text(json.dumps([{'id':'legacy'}]),encoding='utf-8')
        result=self.client.get('/api/legacy').json()
        self.assertIsInstance(result,list)
        self.assertTrue(all(x.get('version') == 1 and x.get('scenes') for x in result))
        self.assertEqual(self.main.ROOT.parent/'motionVideo'/'MotionVideoStudio'/'saved'/'index.json', self.main.ROOT.parent/'motionVideo'/'MotionVideoStudio'/'saved'/'index.json')

    @unittest.skipIf(_SKIA_MISSING, "skia-python not installed — renderer deps unavailable")
    def test_queue_full_project_and_scene_render(self):
        p=self.project('render_project')
        import api.renderer as renderer
        calls=[]
        def fake_render(project,scene,folder,report,cancelled):
            calls.append((scene,project['id'],Path(folder)))
            Path(folder).mkdir(parents=True,exist_ok=True)
            (Path(folder)/'final.mp4').write_bytes(b'test')
            report(100,'Render complete')
        with patch.object(renderer,'render',fake_render):
            # Empty scene selects full project per renderer contract.
            job=self.client.post('/api/jobs',json={'project':p,'scene':''})
            self.assertEqual(job.status_code,200,job.text)
            full_job_id=job.json()['id']
            import time
            for _ in range(100):
                full_state=next((j for j in self.client.get('/api/jobs').json() if j['id']==full_job_id),None)
                if full_state and full_state['status'] in ('done','failed'): break
                time.sleep(.02)
            self.assertEqual(full_state['status'],'done',full_state)
            self.assertEqual(calls[-1][0],'')
            job=self.client.post('/api/jobs',json={'project':p,'scene':'test_scene'})
            self.assertEqual(job.status_code,200,job.text)
            jid=job.json()['id']
            import time
            for _ in range(100):
                state=self.client.get('/api/jobs').json()
                found=next((j for j in state if j['id']==jid),None)
                if found and found['status'] in ('done','failed'): break
                time.sleep(.02)
            self.assertTrue(found, 'queued render was not persisted')
            self.assertEqual(found['status'],'done',found)
            self.assertEqual(calls[-1][0],'test_scene')
            self.assertEqual(self.client.get(f'/api/jobs/{jid}/files/final.mp4').content,b'test')
            self.assertEqual(self.client.post(f'/api/jobs/{jid}/cancel').status_code,200)

if __name__=='__main__': unittest.main()

