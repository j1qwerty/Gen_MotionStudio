import json
import subprocess
import tempfile
import unittest
from pathlib import Path

try:
    import skia  # noqa: F401 — availability probe
    from api.program import run
    from api.draw import paint, WIDTH, HEIGHT
    from api.renderer import render
except ImportError:  # renderer deps missing (e.g. plain venv) — skip, don't break collection
    skia = None
    run = paint = render = None
    WIDTH = HEIGHT = 0

ROOT=Path(__file__).resolve().parents[1]

@unittest.skipIf(skia is None, "skia-python not installed (pip install skia-python)")
class ProgramTests(unittest.TestCase):
    def test_ams_eight_branches_and_skia_paint(self):
        code=(ROOT/'examples'/'ams.py').read_text(encoding='utf-8')
        scenes=[
            'Clarity starts with a shared audit dashboard',
            '75 districts, one annual planning system',
            'Score risk and balance workloads',
            'Evidence connected across the workspace',
            'Escalate issues through committee governance',
            'Review, sign and export the final report',
            'Offline-first web and Android access',
            'Audit Management System — Grand Finale',
        ]
        data={'programs':{'ams':{'code':code,'kind':'draw'}},'times':[1.25,4.5],
              'scene':{'duration':8,'name':'AMS','text':'','voice':'','caption':'','prompt':'','style':''}}
        # Each requested phrase selects a different example branch.
        for index,title in enumerate(scenes):
            data['scene']['text']=title
            frames=run(data)
            self.assertEqual(len(frames),2)
            ops=frames[0]['ams']
            self.assertGreater(len(ops),30)
            self.assertLessEqual(len(ops),1500)
            surface=skia.Surface(WIDTH,HEIGHT)
            surface.getCanvas().clear(skia.ColorWHITE)
            paint(surface.getCanvas(),ops)
            surface.getCanvas().flush()
            self.assertIsNotNone(surface.makeImageSnapshot().encodeToData())
            if index==0:
                (ROOT/'data').mkdir(exist_ok=True)
                surface.makeImageSnapshot().save(str(ROOT/'data'/'ams-check.png'))

    def test_animation_layers_and_rejections(self):
        data={'programs':{'motion':{'kind':'motion','code':'def animate(t, progress, scene):\n return {"x": progress * 100, "opacity": 1-progress}','duration':2,'delay':0,'loop':False}},
              'times':[0,1,2], 'scene':{'duration':2}}
        out=run(data)
        self.assertEqual([round(x['motion']['x']) for x in out],[0,50,100])
        art="def draw(api, t, progress, scene, canvas):\n api.paper(10, 20, 80, 50, '#ffffff', t)\n api.text(scene.get('text', ''), 20, 100)\n"
        layer=run({'programs':{'layer':{'kind':'draw','code':art}},'times':[0], 'scene':{'duration':1,'text':'layer'}})
        self.assertEqual([x[0] for x in layer[0]['layer']],['paper','text'])
        for unsafe in ('import os\ndef draw(api,t,p,s,c): pass', 'def draw(api,t,p,s,c):\n return open("x")', 'def draw(api,t,p,s,c):\n return api.__class__'):
            with self.assertRaises(ValueError):
                run({'programs':{'bad':{'kind':'draw','code':unsafe}},'times':[0], 'scene':{'duration':1}})

    def test_tiny_ams_eight_scene_export(self):
        project=json.loads((ROOT/'examples'/'ams.json').read_text(encoding='utf-8'))
        project.update(width=640,height=360,fps=3,captions=False,speech=False)
        for scene in project['scenes']: scene['duration']=0.7
        with tempfile.TemporaryDirectory(prefix='motionstudio-ams-') as td:
            out=Path(td)/'render'
            render(project,'',out,lambda n,m: None,lambda: False)
            video=out/'final.mp4'
            self.assertTrue(video.is_file())
            from api.renderer import FFMPEG
            ffprobe=Path(__import__('shutil').which('ffprobe') or str(FFMPEG.with_name('ffprobe.exe')))
            result=subprocess.run([str(ffprobe),'-v','error','-show_entries','format=duration','-show_entries','stream=codec_type,width,height','-of','json',str(video)],capture_output=True,text=True,check=True)
            probe=json.loads(result.stdout)
            self.assertTrue(any(s.get('codec_type')=='video' and s.get('width')==640 and s.get('height')==360 for s in probe['streams']),probe)
            self.assertAlmostEqual(float(probe['format']['duration']),5.6,delta=0.4)

    def test_character_effect_motion_and_score_audio_export(self):
        project=json.loads((ROOT/'api'/'example.json').read_text(encoding='utf-8'))
        scene=project['scenes'][0]
        project.update(width=640,height=360,fps=3,captions=False,speech=False)
        scene['duration']=1
        character="def draw(api, t, progress, scene, canvas):\n api.circle(320, 180, 60, '#6c4ab6')\n api.text('Auditor', 320, 270, 24, '#ffffff', True, 'center')\n"
        motion="def animate(t, progress, scene):\n return {'x': progress * 8, 'rotation': progress * 10, 'opacity': 1.0}\n"
        effect="def draw(api, t, progress, scene, canvas):\n api.box(250, 100, 140, 140, '#d8efe9', 18)\n"
        score="def score(scene, api):\n api.note(0, 0.6, 440, 0.12)\n"
        scene.update(code=character,layers=[],style='')
        project['presets']=[{'id':'custom-motion','kind':'motion','code':motion,'duration':1,'delay':0,'loop':False},
                            {'id':'custom-effect','kind':'effect','code':effect,'duration':1,'delay':0,'loop':False}]
        # Bind a custom score program as a scene-level audio script if supported by project plan.
        project['code']=score
        with tempfile.TemporaryDirectory(prefix='motionstudio-custom-') as td:
            out=Path(td)/'render'
            render(project,scene['id'],out,lambda n,m:None,lambda:False)
            from api.renderer import FFMPEG
            ffprobe=Path(__import__('shutil').which('ffprobe') or str(FFMPEG.with_name('ffprobe.exe')))
            probe=json.loads(subprocess.run([str(ffprobe),'-v','error','-show_entries','stream=codec_type','-of','json',str(out/'final.mp4')],capture_output=True,text=True,check=True).stdout)
            self.assertTrue(any(s.get('codec_type')=='audio' for s in probe['streams']),probe)

if __name__=='__main__': unittest.main()
