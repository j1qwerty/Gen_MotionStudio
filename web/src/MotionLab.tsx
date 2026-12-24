import {useEffect,useMemo,useState} from 'react'
import CodeMirror from '@uiw/react-codemirror'
import {python} from '@codemirror/lang-python'
import {json} from '@codemirror/lang-json'
import {Copy,Play,Pause,Upload,RotateCcw,CodeXml,ClipboardPaste,CheckCheck,Save,Maximize,ChevronsRight,Bookmark} from 'lucide-react'
import {useStudio,type Scope} from './studio'
import {B,Check,Input,Area,Modal,Select,api,copy,notice,pick,download} from './ui'
import {type Project,type Scene,type Layer,type Cue,type Preset,uid,layer,lengthOf,startOf,clock} from './model'
import {Preview,Sound} from './Preview'
import {frames,score,useSound} from './program'
import {format,diffs,Delta} from './Diff'
import {createElement,promptForElement} from './libraryApi'

const header='import math\n\ndef draw(canvas, t, progress, scene, api):\n'
export const templates:Record<string,string>={
 video:header+`    api.clear("#17152e")
    for i in range(15):
        angle = t * 0.6 + i * math.pi * 2 / 15
        radius = 242 + 42 * math.sin(t * 2 + i)
        x = 640 + radius * math.cos(angle)
        y = 360 + radius * math.sin(angle)
        api.circle(x, y, 12 + i, "#b59aff")
    api.text(scene["text"], 640, 378, 48, "#fff9ed", True, "center")
`,
 character:header+`    y = 360 + 24 * math.sin(t * 3)
    api.circle(640, y, 249, "#352844")
    api.circle(640, y, 230, "#ffae71")
    for x in [558, 722]:
        api.circle(x, y - 28, 44, "#fff9ed")
        api.circle(x + 10 * math.sin(t * 2), y - 26, 23, "#241e39")
    api.line(596, y + 77, 640, y + 98, "#352844", 16)
    api.line(640, y + 98, 684, y + 77, "#352844", 16)
`,
 motion:`import math

def animate(t, progress, scene):
    a = progress * math.pi * 2
    return {"x": 5 * math.sin(a), "y": -8 * math.sin(a)**2,
            "rotation": 9 * math.sin(a), "scale": 1 + 0.06 * math.sin(a),
            "opacity": 1}
`,
 effect:header+`    for i in range(16):
        a = 2 * math.pi * i / 16 + t
        r = 285 + 26 * math.sin(i + t * 4)
        api.circle(640 + r * math.cos(a), 360 + r * math.sin(a),
                   5 + i % 4 * 3, "#ffdb7f")
`,
 audio:`def score(cue, api):
    melody = [293.66, 369.99, 440, 554.37, 659.25, 440]
    for i in range(int(cue["duration"] * 2)):
        api.note(i * 0.5, 0.9, melody[i % 6], 0.2)
`,
 style:header+`    api.clear("#27223e")
    for i in range(9):
        api.circle(1100, 340, 740 - 76 * i + 18 * math.sin(t + i),
                   ["#463158", "#bb6a8a", "#f7b179"][i % 3])
`
}
templates.scene=templates.video;templates.layer=templates.character
const kinds:Record<string,string>={video:'Whole video',scene:'Scene',character:'Character',layer:'Graphic layer',motion:'Animation',effect:'Effect',style:'Art style',audio:'Audio cue'}
function starter(kind:string,p:Project,s:Scene):any{
 const id=uid(),name='New '+kinds[kind].toLowerCase()
 if(kind==='video')return {...p,id,name,code:'',audio:[],markers:[],scenes:[starter('scene',p,s)]}
 if(kind==='scene')return {...s,id,name,code:'',layers:[],duration:5,style:'',background:'#17152e',camera:'Still',transition:'Cut',caption:'',voice:'',prompt:''}
 if(kind==='layer'||kind==='character')return {...layer('character','',name),size:45}
 if(kind==='style')return {id,name,description:'',font:'Georgia',guidance:'',source:'Motion code',colors:['#27223e','#bb6a8a','#f7b179'],background:'#27223e'}
 if(kind==='audio')return {id,name,kind:'music',src:'',scene:'',start:0,trim:0,duration:Math.min(180,lengthOf(p)),volume:.9,fade:0,loop:false,muted:false,prompt:{}}
 return {id,name,kind,action:kind==='motion'?'Drift':'Glow',duration:2,delay:0,loop:true,intensity:1,easing:'linear',frames:[]}
}
function AudioPlayer({cue}:{cue:Cue}){const src=useSound(cue);return <audio controls src={src||undefined}/>}
function Player({p,index,whole}:{p:Project,index:number,whole:boolean}){
 const [t,seek]=useState(0),[running,play]=useState(false)
 const total=whole?lengthOf(p):p.scenes[index].duration
 const offset=whole?0:startOf(p,index)
 const i=whole?Math.max(0,p.scenes.findLastIndex((_,n)=>startOf(p,n)<=t)):index
 useEffect(()=>{if(!running)return
 let raf=0;const begin=performance.now()
 function next(now:number){seek((t+(now-begin)/1000)%total);raf=requestAnimationFrame(next)}
 raf=requestAnimationFrame(next);return()=>cancelAnimationFrame(raf)},[running,total])
 return <div className="stack labPlayer"><div className="row"><strong className="grow truncate">{p.scenes[i].name}</strong><B tip="Full screen preview" onClick={e=>e.currentTarget.closest('.labPlayer')?.requestFullscreen()}><Maximize/></B></div>
 <div className="playerFrame" style={{maxWidth:Math.min(760,360*p.width/p.height)}}><Preview p={p} s={p.scenes[i]} time={Math.max(0,t+offset-startOf(p,i))} playing={running}/></div>
 <div className="row"><B className="primary" tip={running?'Pause preview':'Play preview'} onClick={()=>play(!running)}>{running?<Pause/>:<Play/>}</B><input type="range" aria-label="Scrub code preview" className="grow" min={0} max={total} step={.01} value={t} onChange={e=>{play(false);seek(+e.target.value)}}/><small>{clock(t)} / {clock(total)}</small></div>
 {whole&&<div className="row sceneJumps">{p.scenes.map((s,n)=><B key={s.id} tip={s.name} className={n===i?'active':''} onClick={()=>seek(startOf(p,n))}>{n+1}</B>)}</div>}
 {p.audio.filter(c=>c.code||c.src).map(c=><Sound p={p} c={c} key={c.id} time={t+offset} playing={running}/>)}</div>
}
const groups:Record<string,string>={project:'video',scenes:'scene',characters:'character',layers:'layer',styles:'style',audio:'audio',templates:'scene'}
const LIB_KIND:Record<string,string>={video:'scene',scene:'scene',character:'character',layer:'snippet',style:'style',effect:'effect',motion:'animation',audio:'sound'}
export default function MotionLab({scope}:{scope:Scope}){
 const {p,s,l,i,open,edit,create,seek,select,show,confirm}=useStudio()
 const group=scope.group
 const fresh=scope.fresh
 const existing=group==='project'?p:group==='layers'?s.layers.find(t=>t.id===scope.id):(p as any)[group]?.find((t:any)=>t.id===scope.id)
 const kind=fresh||groups[group]||existing?.kind||'scene'
 const [initial]=useState<any>(()=>fresh?starter(kind,p,s):existing)
 const [code,write]=useState<string>(initial.code|| (fresh?templates[kind]:''))
 const [name,rename]=useState(initial.name as string)
 const [tab,switchTab]=useState('Python'),[instructions,direct]=useState(''),[selection,highlight]=useState('')
 const [error,fail]=useState(''),[busy,wait]=useState(false),[ready,mark]=useState(false)
 const [hide,hideLayers]=useState(false),[custom,customize]=useState<any>(null)
 const [text,setText]=useState<string>()
 const [place,placeNow]=useState(kind==='character'&&!!fresh)
 const [target,choose]=useState(l?.id||s.layers.at(-1)?.id||'')
 const original=custom||initial
 const item=useMemo(()=>({...original,name,code}),[original,name,code])
 function build(v:any,preview=false){
 let project=structuredClone(p)
 let index=i
 const scene=project.scenes[i]
 const put=(items:any[])=>{const idx=items.findIndex(x=>x.id===v.id);if(idx<0)items.push(v);else items[idx]=v}
 if(kind==='video'){project=structuredClone(v);index=0;if(hide)project.scenes.forEach(x=>x.layers=[])}
 if(kind==='scene'){
 const value={...v,layers:hide?[]:v.layers}
 if(group==='templates'&&!preview)put(project.templates)
 else if(group==='templates'){project.scenes=[value];project.templates=[];index=0;project.audio=[]}
 else{put(project.scenes);index=project.scenes.findIndex(x=>x.id===v.id)}
 }
 if(kind==='layer')put(scene.layers)
 if(kind==='style'){put(project.styles);if(preview||fresh){scene.style=v.id;scene.background=v.background;if(preview){project.code='';scene.code=''}}}
 if(kind==='character'){
 put(project.characters)
 for(const a of project.scenes)for(const t of a.layers)if(t.origin===v.id){t.code=v.code;t.src=v.src;t.name=v.name}
 if(preview)scene.layers=[{...v,x:50,y:50,size:72,id:'preview-'+v.id.slice(0,40)}]
 else if(place)scene.layers.push({...v,id:uid(),origin:v.id})
 }
 if(kind==='motion'||kind==='effect'){
 put(project.presets)
 const aim=scene.layers.find(t=>t.id===target)
 if(aim&&(preview||fresh)){if(kind==='motion')aim.motion=v.id;else aim.effect=v.id}
 else if(preview){const test={...layer('circle'),color:'#c6aeff',[kind]:v.id};scene.layers.push(test)}
 }
 if(kind==='audio')put(project.audio)
 return {project,index}
 }
 const [view,update]=useState(()=>build(fresh?item:initial,true))
 const [version,bump]=useState(0)
 const dirty=code!==(initial.code||'')||name!==initial.name||!!custom||text!==undefined
 function invalidate(){mark(false);fail('')}
 const toJSON=(v:any)=>JSON.stringify(v,null,2)
 const jsonText=text??toJSON(item)
 const template=templates[kind]
 const prompt=['Create a '+kinds[kind]+' for MotionStudio named '+name+'.',instructions||'Make a polished, original motion graphic with deliberate timing.', 'Return Python source only. Keep the entry point shown below. Use import math only, ordinary helper functions, for loops, lists and dictionaries. No file, network, third party imports or private attributes.',
 kind==='audio'?'score(cue, api) emits api.note(start_seconds, duration_seconds, frequency_hz, volume_0_to_1).':kind==='motion'?'animate(t, progress, scene) returns x/y offset in percentage points, rotation in degrees, scale and opacity multipliers.':'draw(canvas, t, progress, scene, api) draws on 1280 × 720. t is video seconds, progress runs from 0 to 1. scene["text"] is the scene name. Use #RRGGBB colors. api supports clear(color), rect(x,y,w,h,color), box(x,y,w,h,color,radius), paper(x,y,w,h,color,angle), circle(x,y,r,color), line(x1,y1,x2,y2,color,width), polygon(points,color), text(s,x,y,size,color,bold,align), save(), restore(), translate(x,y), rotate(degrees,cx,cy), scale(x,y). '+(['character','layer','effect'].includes(kind)?'Use a transparent background and center art at 640,360.':''),
 'Timing: '+(kind==='video'?item.scenes.map((a:Scene)=>a.name+' '+a.duration+'s').join(', '):s.name+' '+s.duration+'s'), 'Example format:',template,code&&code!==template?'Existing source to revise:\n'+code:''].join('\n\n')
 async function validate(){
 wait(true);fail('');mark(false)
 try{
 let value=item
 if(text!==undefined){
 const parsed=JSON.parse(text)
 if(!parsed||Array.isArray(parsed)||typeof parsed!=='object'||parsed.id&&parsed.id!==item.id)throw Error('Supply an object with the original ID.')
 value={...item,...parsed};if(typeof value.code!=='string')throw Error('Code must be a string.')
 }
 if(fresh&&!value.code?.trim())throw Error('Enter a program or load the starter.')
 const saved=build(value),next=build(value,true)
 await api('validate',saved.project)
 if(kind==='audio'&&value.code)await score(value)
 else if(kind!=='audio'){
 const scene=next.project.scenes[next.index]
 await frames(next.project,scene,0)
 }
 if(text!==undefined){customize(value);rename(value.name);write(value.code);setText(undefined)}
 update(next);bump(x=>x+1);mark(true)
 }catch(e){fail(String(e))}finally{wait(false)}
 }
 async function saveToLibrary(){
  wait(true)
  try{
   const libKind=LIB_KIND[kind]||'snippet'
   const r=await promptForElement({kind:libKind,instructions:'Create '+kinds[kind]+' named '+name+'.',code,data:(item as any).data||{},context:{project:p.name,scene:s.name}})
   await createElement({kind:libKind as any,name,tags:[],description:'Saved from project '+p.name,code,prompt:r.prompt,data:(item as any).data||{}})
   notice('Saved to library as '+libKind)
  }catch(e){fail(String(e))}finally{wait(false)}
 }
 async function apply(){
 wait(true)
 try{
 const {project,index}=build(item)
 if(kind==='video'&&fresh)await create(project)
 else{edit(project);if(kind==='scene'&&group!=='templates'){seek(startOf(project,index));show('Scenes')}if(kind==='layer')select(item.id);open('')}
 notice('Motion saved')
 }catch(e){fail(String(e))}finally{wait(false)}
 }
 const content=tab==='Python'?code:tab==='JSON'?jsonText:prompt
 function replace(v:string){invalidate();if(tab==='JSON')setText(v);else write(v.replace(/^\x60{3}(?:python|py)?\s*/i,'').replace(/\x60{3}\s*$/,''))}
 return <Modal wide title={kinds[kind]+' · Motion code'} close={()=>dirty?confirm('Discard uncommitted motion edits?',()=>open('')):open('')}>
 <div className="stack">
 <div className="row wrap"><div className="tabs">{['Python','JSON','Prompt'].map(t=><B key={t} className={tab===t?'current':''} onClick={()=>{switchTab(t);highlight('')}}>{t}</B>)}</div><span className="grow"/>
 <B className="bordered" onClick={()=>copy(content||template)}><Copy/> Copy {tab}</B>
 <B disabled={!selection} onClick={()=>copy(selection)}>Copy selection</B>
 {tab!=='Prompt'&&<><B tip="Paste" onClick={()=>navigator.clipboard.readText().then(replace).catch(notice)}><ClipboardPaste/></B><B tip="Import file" onClick={()=>pick(tab==='Python'?'.py,.txt':'.json,.txt',async file=>replace(await file.text()))}><Upload/></B></>}</div>
 <div className="labGrid">
 <div className="stack labEditor">
 {tab==='Prompt'?<><Area label="What should the generator make?" value={instructions} set={direct} rows={3}/><textarea aria-label="Generation prompt" readOnly rows={12} value={prompt}/></>:<>
 <div className="row wrap"><B onClick={()=>replace(tab==='Python'?template:toJSON({...initial,code:template}))}>Load starter</B><B onClick={()=>copy(tab==='Python'?template:toJSON({...initial,code:template}))}>Copy format</B><B onClick={()=>{invalidate();setText(undefined);write(initial.code||'');customize(null);rename(initial.name)}}><RotateCcw/> Reset</B></div>
 <CodeMirror height="min(43vh,410px)" theme={document.documentElement.dataset.theme==='dark'?'dark':'light'} value={content} extensions={[tab==='Python'?python():json()]} onChange={replace} onUpdate={v=>{const a=v.state.selection.main;highlight(v.state.sliceDoc(a.from,a.to))}}/>
 </>}
 </div>
 <div className="stack">
 <Input label="Name" value={name} set={v=>{rename(v);invalidate()}}/>
 {['motion','effect'].includes(kind)&&<Select label="Preview layer" value={target} options={[['','Sample circle'],...s.layers.map(a=>[a.id,a.name] as [string,string])]} set={v=>{choose(v);invalidate()}}/>}
 {kind==='audio'?<AudioPlayer cue={view.project.audio.find(a=>a.id===item.id)!}/>:<Player key={version} p={view.project} index={view.index} whole={kind==='video'}/>}
 <p>{ready?'Validated preview':fresh?'Starter preview':'Saved version'} · {kind==='audio'?'Scores can run up to 180 seconds.':'Validate edits to refresh this player.'}</p>
 {kind==='character'&&<Check label="Place a copy in the current scene" value={place} set={v=>{placeNow(v);invalidate()}}/>}
 {['video','scene'].includes(kind)&&!fresh&&<Check label="Remove existing visual layers on apply" value={hide} set={v=>{hideLayers(v);invalidate()}}/>}
 {tab==='Python'&&text!==undefined&&<p className="error">Validate the pending JSON changes or reset before editing Python.</p>}
 {error&&<p className="error" role="alert">{error}</p>}
 </div></div>
 {ready&&<details><summary>Review changes</summary><div className="diffList">{diffs(initial,item).map(d=><Delta key={d.keys.join('.')} d={d}/>)}</div></details>}
 <div className="row wrap"><small className="grow">Use trusted code. Local Python supports math and drawing helpers.</small>
 <B className="bordered" disabled={busy} onClick={saveToLibrary} tip="Save this element to the global library"><Bookmark/> Save to library</B>
 <B className="bordered" disabled={busy} onClick={validate}><CheckCheck/> {busy?'Working…':'Validate & preview'}</B><B className="primary" disabled={!ready||busy} onClick={()=>hide?confirm('Remove the current visual layers and apply this code?',apply):apply()}><Save/> {fresh?'Create':'Apply'}</B></div>
 </div></Modal>
}

