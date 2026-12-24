import json
import os
import subprocess
import tempfile
import unittest
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

class RendererContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.py = ROOT.parents[1] / '.venv' / 'Scripts' / 'python.exe'
        cls.ffmpeg = Path(r'E:\programs\ffmpeg\ffmpeg-9.1-essentials_build\bin\ffmpeg.exe')
        import shutil as _sh; cls.ffprobe = Path(_sh.which('ffprobe') or str(cls.ffmpeg.with_name('ffprobe.exe')))

    def setUp(self):
        if not self.py.exists(): self.skipTest('project venv unavailable')
        try:
            subprocess.run([str(self.py), '-c', 'import api.renderer'], cwd=ROOT, check=True, capture_output=True)
        except Exception as e: self.skipTest(f'render dependencies unavailable: {e}')
        if not self.ffmpeg.exists() or not self.ffprobe.exists(): self.skipTest('FFmpeg tools unavailable')

    def test_renders_scene_layers_audio_and_cover(self):
        # Render into a temporary folder; generated inputs are isolated here too.
        with tempfile.TemporaryDirectory(prefix='motionstudio-test-') as td:
            work = Path(td)
            wav = work / 'tone.wav'
            with wave.open(str(wav), 'wb') as f:
                f.setnchannels(1); f.setsampwidth(2); f.setframerate(44100)
                f.writeframes(b'\0\0' * 44100)
            project = {
                'version':1,'id':'test','name':'test','width':320,'height':180,'fps':10,
                'captions':True,'speech':False,'background':'#26334a',
                'presets':[{'id':'drift','action':'Drift','duration':1,'delay':0,'easing':'linear','intensity':1,'loop':False,'frames':[]}],
                'audio':[{'id':'tone','name':'tone','kind':'music','src':'/art/horizon.wav','scene':'scene','start':0,'trim':0,'duration':1,'volume':0.5,'fade':0,'loop':False,'muted':False}],
                'scenes':[{'id':'scene','name':'test','duration':1,'background':'#26334a','style':'','camera':'Still','transition':'Cut','prompt':'','voice':'','caption':'A test caption','layers':[
                    {'id':'title','type':'text','name':'title','text':'MotionStudio','src':'','x':50,'y':45,'size':18,'rotation':0,'opacity':1,'color':'#ffffff','font':'Arial','motion':'drift','effect':'','hidden':False},
                    {'id':'box','type':'box','name':'box','text':'','src':'','x':25,'y':70,'size':20,'rotation':0,'opacity':1,'color':'#ff5500','font':'Arial','motion':'','effect':'','hidden':False}
                ]}]
            }
            code = r'''import sys
from pathlib import Path
from api.renderer import render
p = __import__('json').loads(sys.argv[1]); folder=Path(sys.argv[2]); reports=[]
render(p, 'scene', folder, lambda n,m: reports.append((n,m)), lambda: False)
assert (folder/'final.mp4').is_file() and (folder/'cover.png').is_file()
assert (folder/'captions.srt').is_file()
'''
            subprocess.run([str(self.py), '-c', code, json.dumps(project), str(work/'out')], cwd=ROOT, check=True, timeout=90)
            info = subprocess.run([str(self.ffprobe), '-v','error','-show_entries','format=duration','-show_entries','stream=codec_type,width,height','-of','json',str(work/'out'/'final.mp4')],capture_output=True,text=True,check=True)
            probe = json.loads(info.stdout); streams = probe['streams']
            self.assertTrue(any(s.get('codec_type') == 'video' and s.get('width') == 320 and s.get('height') == 180 for s in streams))
            self.assertTrue(any(s.get('codec_type') == 'audio' for s in streams), 'music cue should be muxed into the rendered MP4')
            self.assertAlmostEqual(float(probe['format']['duration']), 1, delta=.25)
            self.assertIn('A test caption', (work/'out'/'captions.srt').read_text(encoding='utf-8'))


    def test_example_project_full_timeline_renders_artwork_layers_and_music(self):
        project=json.loads((ROOT/'api'/'example.json').read_text(encoding='utf-8'))
        project['width']=320; project['height']=180; project['fps']=5; project['captions']=True
        for i,scene in enumerate(project['scenes']):
            scene['duration']=0.6
            scene['caption']=f"Scene {i+1} caption"
        code="""import sys
from pathlib import Path
from api.renderer import render
p=__import__('json').loads(sys.argv[1]); folder=Path(sys.argv[2]); reports=[]
render(p, '', folder, lambda n,m: reports.append((n,m)), lambda: False)
assert (folder/'final.mp4').is_file() and (folder/'cover.png').is_file()
assert (folder/'captions.srt').is_file()
"""
        with tempfile.TemporaryDirectory(prefix='motionstudio-example-') as td:
            output=Path(td)/'render'
            subprocess.run([str(self.py),'-c',code,json.dumps(project),str(output)],cwd=ROOT,check=True,timeout=120)
            probe_raw=subprocess.run([str(self.ffprobe),'-v','error','-show_entries','format=duration','-show_entries','stream=codec_type,width,height','-of','json',str(output/'final.mp4')],capture_output=True,text=True,check=True)
            probe=json.loads(probe_raw.stdout); streams=probe['streams']
            self.assertTrue(any(x.get('codec_type')=='video' and x.get('width')==320 and x.get('height')==180 for x in streams),probe)
            self.assertTrue(any(x.get('codec_type')=='audio' for x in streams),'example music cue missing from full project render')
            self.assertAlmostEqual(float(probe['format']['duration']),3.0,delta=.4)
            captions=(output/'captions.srt').read_text(encoding='utf-8')
            for i in range(1,6): self.assertIn(f'Scene {i} caption',captions)
            for i in range(5):
                raw=subprocess.run([str(self.ffmpeg),'-v','error','-ss',str(i*.6+.2),'-i',str(output/'final.mp4'),'-frames:v','1','-vf','scale=32:18','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True,check=True).stdout
                self.assertEqual(len(raw),32*18*3)
                colors={tuple(raw[n:n+3]) for n in range(0,len(raw),3)}
                self.assertGreater(len(colors),20,f'scene {i} frame appears blank or flat')
                self.assertGreater(max(raw)-min(raw),40,f'scene {i} frame lacks artwork color range')

if __name__ == '__main__': unittest.main()
