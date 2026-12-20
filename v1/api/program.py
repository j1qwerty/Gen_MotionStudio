"""Drawing-only Python subset. No user program is evaluated in the API process."""
import ast,json,math,re,subprocess,sys,threading,traceback
from pathlib import Path

NODES=set("""Module Expr Import alias FunctionDef arguments arg Return Assign AugAssign If For Break Continue Pass Name Constant Attribute Subscript Slice List Tuple Dict JoinedStr FormattedValue Load Store Call keyword IfExp Compare BoolOp BinOp UnaryOp Add Sub Mult Div FloorDiv Mod Pow UAdd USub And Or Not Eq NotEq Gt GtE Lt LtE In NotIn Is IsNot""".split())
METHODS=set("get append lower upper strip split startswith endswith replace text paper rect box circle line polygon rotate translate scale save restore clear note image".split())
SRC_OK=re.compile(r"^/(art|media)/[A-Za-z0-9_. -]{1,160}$")
FUNCS=dict(abs=abs,min=min,max=max,round=round,range=range,enumerate=enumerate,len=len,int=int,float=float,str=str,zip=zip,sum=sum,bool=bool)
def check(code,kind):
 if len(code)>64000:raise ValueError("Limit a program to 64,000 characters")
 tree=ast.parse(code,filename="motion.py")
 defs={f.name for f in tree.body if isinstance(f,ast.FunctionDef)}
 name={'motion':'animate','audio':'score'}.get(kind,'draw')
 if name not in defs:raise ValueError("Define "+name+" using the signature in the template.")
 for node in ast.walk(tree):
  def reject(reason):raise ValueError(f"Line {getattr(node,'lineno',1)}: {reason}")
  if type(node).__name__ not in NODES:reject(type(node).__name__+' is unavailable in drawing code')
  if isinstance(node,ast.Import) and (len(node.names)!=1 or node.names[0].name!='math' or node.names[0].asname):reject("Only import math is supported")
  if isinstance(node,ast.FunctionDef) and (node.decorator_list or node.name.startswith('_')):reject("Use ordinary functions")
  if isinstance(node,ast.Name) and node.id.startswith('_') and node.id!='_':reject("Private names are unavailable")
  if isinstance(node,ast.Attribute):
   if node.attr.startswith('_') or isinstance(node.ctx,ast.Store):reject("Invalid attribute")
   if node.attr not in METHODS and not (isinstance(node.value,ast.Name) and node.value.id=='math' and hasattr(math,node.attr)):reject("Unsupported operation "+node.attr)
  if isinstance(node,ast.Call):
   if isinstance(node.func,ast.Name):
    if node.func.id not in FUNCS and node.func.id not in defs:reject("Unsupported function "+node.func.id)
   elif not isinstance(node.func,ast.Attribute):reject("Use a named function")
 tree.body=[n for n in tree.body if not isinstance(n,ast.Import)]
 return tree,name

class Art:
 def __init__(self):self.ops=[]
 def emit(self,*args):
  if len(self.ops)>=1500:raise ValueError("Maximum 1,500 operations per frame")
  self.ops.append(args)
 def text(self,s,x,y,size=28,color='#29253B',bold=False,align='left'):self.emit('text',str(s)[:4096],x,y,size,color,bold,align)
 def line(self,x1,y1,x2,y2,color='#D1C7B7',width=3):self.emit('line',x1,y1,x2,y2,color,width)
 def box(self,x,y,w,h,color='#FFFCF4',radius=12,fill2='',stroke='',stroke_width=4):self.emit('box',x,y,w,h,color,radius,fill2,stroke,stroke_width)
 def rect(self,x,y,w,h,color='#FFFCF4'):self.emit('rect',x,y,w,h,color)
 def circle(self,x,y,r,color,fill2='',stroke='',stroke_width=4):self.emit('circle',x,y,r,color,fill2,stroke,stroke_width)
 def paper(self,x,y,w,h,color='#FFFCF4',angle=0):self.emit('paper',x,y,w,h,color,angle)
 def polygon(self,points,color):self.emit('polygon',points,color)
 def clear(self,color):self.emit('clear',color)
 def save(self):self.emit('save')
 def restore(self):self.emit('restore')
 def translate(self,x,y):self.emit('translate',x,y)
 def rotate(self,angle,cx=0,cy=0):self.emit('rotate',angle,cx,cy)
 def scale(self,x,y=None):self.emit('scale',x,x if y is None else y)
 def note(self,start,duration,hz,volume=.2):self.emit('note',start,duration,hz,volume)
 def image(self,src,x,y,w,h,angle=0):
  """Draw a registered media file (/art/ or /media/) inside code programs."""
  if not SRC_OK.match(str(src)):raise ValueError('image src must start with /art/ or /media/')
  w=abs(float(w));h=abs(float(h))
  if not (0<w<=4000 and 0<h<=4000):raise ValueError('image size out of range')
  self.emit('image',str(src),x,y,w,h,float(angle))

def worker(data):
 scripts=[]
 for key,item in data['programs'].items():
  tree,name=check(item['code'],item['kind'])
  ns={'__builtins__':FUNCS.copy(),'math':math}
  exec(compile(tree,"motion.py","exec"),ns)
  scripts.append((key,item,name,ns[name]))
 frames=[]
 for t in data['times']:
  row={}
  for key,item,name,fn in scripts:
   scene=dict(data['scene']);scene['local']=t;scene['target']=item.get('target',{})
   elapsed=max(0,t-item.get('delay',0));u=elapsed/item.get('duration',scene['duration'])
   progress=u%1 if item.get('loop') else min(1,u)
   art=Art()
   if name=='animate':
    values=fn(t,progress,scene)
    if not isinstance(values,dict) or set(values)-{'x','y','rotation','scale','opacity'}:raise ValueError('animate must return a transform dictionary')
    row[key]={k:float(v) for k,v in values.items()}
   elif name=='score':
    fn(scene,art);row[key]=art.ops
   else:
    fn(art,t+data.get('offset',0),progress,scene,art);row[key]=art.ops
  frames.append(row)
 encoded=json.dumps(frames,allow_nan=False,separators=(',',':'))
 if len(encoded)>12_000_000:raise ValueError('Too many drawing commands. Simplify this program.')
 return encoded

slots=threading.BoundedSemaphore(3)
def run(data):
 if not data['programs']:return [{} for _ in data['times']]
 with slots:
  try:proc=subprocess.run([sys.executable,'-I','-S',str(Path(__file__).resolve())],input=json.dumps(data).encode(),capture_output=True,timeout=7)
  except subprocess.TimeoutExpired:raise ValueError("Drawing code exceeded the seven-second batch limit")
 if proc.returncode:raise ValueError(proc.stderr.decode('utf8',errors='replace')[-1000:] or 'Drawing worker stopped. Reduce memory use.')
 return json.loads(proc.stdout)

def plan(p,s):
 programs={}
 def add(key,obj,kind='draw'):
  if not obj or not obj.get('code'):return
  programs[key]=dict(code=obj['code'],kind=kind,target={k:v for k,v in obj.items() if k in ('name','text','color','size','intensity','colors')})
  if kind in ('motion','effect'):
   programs[key].update(duration=obj['duration'],delay=obj['delay'],loop=obj['loop'])
 styles={a['id']:a for a in p.get('styles',[])};presets={a['id']:a for a in p.get('presets',[])}
 add('base',s if s.get('code') else p if p.get('code') else styles.get(s.get('style','')))
 for sid in s.get('styles',[]) or []:  # secondary art styles contribute code after the base program
  add('style'+sid,styles.get(sid))
 for l in s['layers']:
  if l.get('hidden'):continue
  add('layer'+l['id'],l)
  for kind in ('motion','effect'):add(kind+l['id'],presets.get(l[kind]),kind)
 i=next((n for n,a in enumerate(p['scenes']) if a['id']==s['id']),0)
 return dict(programs=programs,scene=dict(name=s['name'],text=s['name'],voice=s.get('voice',''),caption=s.get('caption',''),visual=s.get('prompt',''),prompt=s.get('prompt',''),duration=s['duration'],index=i,total=len(p['scenes']),style=s.get('style',''),
        styles=[styles[key]['name'] for key in [s.get('style'),*s.get('styles',[])] if key in styles],
        palette=[color for key in [s.get('style'),*s.get('styles',[])] if key in styles for color in styles[key].get('colors',[])],
        dialogue=s.get('dialogue',[])),offset=sum(a['duration'] for a in p['scenes'][:i]))

if __name__=='__main__':
 try:
  if sys.platform=='win32':
   import ctypes
   kernel=ctypes.WinDLL('kernel32')
   kernel.CreateJobObjectW.restype=ctypes.c_void_p
   handle=ctypes.c_void_p(kernel.CreateJobObjectW(None,None))
   limits=ctypes.create_string_buffer(144)
   ctypes.c_uint32.from_buffer(limits,16).value=0x100
   ctypes.c_size_t.from_buffer(limits,112).value=384*1024**2
   if handle and kernel.SetInformationJobObject(handle,9,limits,len(limits)):
    kernel.AssignProcessToJobObject(handle,ctypes.c_void_p(-1))
  sys.stdout.buffer.write(worker(json.load(sys.stdin.buffer)).encode())
 except BaseException as ex:
  line=next((f.lineno for f in reversed(traceback.extract_tb(ex.__traceback__)) if f.filename=='motion.py'),None)
  msg=(f'Line {line}: ' if line else '')+type(ex).__name__+': '+str(ex)
  sys.stderr.buffer.write(msg[:1000].encode());sys.exit(1)


