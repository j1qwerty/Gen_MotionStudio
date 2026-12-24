import { useState } from "react";
import {
  Plus,
  Trash2,
  Copy,
  GripVertical,
  Ellipsis,
  Upload,
  Type,
  Square,
  Circle,
  ArrowDown,
  ArrowUp,
  Sparkles,
  CodeXml,
  Bookmark,
  Music,
  Play,
  UserRound,
  Image as Pic,
  FolderInput,
  RotateCcw,
} from "lucide-react";
import {
  type Scene,
  type Layer,
  type Asset,
  type Cue,
  type Preset,
  type Style,
  uid,
  lengthOf,
  layer,
  startOf,
} from "./model";
import {
  B,
  Input,
  Area,
  Select,
  Num,
  Check,
  Pop,
  F,
  move,
  notice,
  api,
  copy,
  Tip,
} from "./ui";
import { useStudio, fonts, replaceSource } from "./studio";
import { Preview } from "./Preview";
import { Header, cloneScene } from "./Inspector";
import { Library } from "./Library";
export function Scenes() {
  const { p, i, edit, seek, addScene, remove, assist, confirm } = useStudio();
  function reorder(from: number, to: number) {
    const scenes = move(p.scenes, from, to);
    edit({ scenes });
    seek(startOf({ ...p, scenes }, to));
  }
  return (
    <>
      <div className="panelTitle">
        <h2>Scenes</h2>
        <small>{p.scenes.length}</small>
        <span className="grow" />
        <Pop label="Scene templates" trigger={<Bookmark />}>
          {!p.templates.length && (
            <p>Save a scene as a template from its options menu.</p>
          )}
          {p.templates.map((t) => (
            <div className="row" key={t.id}>
              <B onClick={() => addScene(t)}>{t.name}</B>
              <B
                tip="Delete template"
                onClick={() =>
                  confirm("Remove template?", () =>
                    edit({ templates: p.templates.filter((x) => x !== t) }),
                  )
                }
              >
                <Trash2 />
              </B>
            </div>
          ))}
        </Pop>
        <B tip="Add scene" onClick={() => addScene()}>
          <Plus />
        </B>
      </div>
      <div className="scroll sceneList">
        {p.scenes.map((a, n) => (
          <div
            key={a.id}
            className={"sceneRow " + (n === i ? "selected" : "")}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("text/scene", String(n))}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const from = e.dataTransfer.getData("text/scene");
              if (from) reorder(+from, n);
            }}
          >
            <button
              className="sceneItem"
              aria-label={"Go to " + a.name}
              onClick={() =>
                seek(
                  startOf(p, n) +
                    (a.transition === "Cut"
                      ? 0
                      : Math.min(0.5, a.duration / 2)),
                )
              }
            >
              <span className="sceneNum">{String(n + 1).padStart(2, "0")}</span>
              <div className="thumb">
                <Preview p={p} s={a} />
              </div>
              <span className="sceneMeta">
                <strong>{a.name || "Untitled"}</strong>
                <span>{a.duration.toFixed(1)}s</span>
              </span>
            </button>
            <Pop label={"Options for " + a.name} trigger={<Ellipsis />}>
              <B onClick={() => addScene(a, n + 1)}>
                <Copy /> Duplicate
              </B>
              <B disabled={!n} onClick={() => reorder(n, n - 1)}>
                <ArrowUp /> Move up
              </B>
              <B
                disabled={n === p.scenes.length - 1}
                onClick={() => reorder(n, n + 1)}
              >
                <ArrowDown /> Move down
              </B>
              <B onClick={() => assist({ group: "scenes", id: a.id })}>
                <Sparkles /> AI Assist
              </B>
              <B
                onClick={() => {
                  edit({ templates: [...p.templates, cloneScene(a)] });
                  notice("Scene template saved");
                }}
              >
                <Bookmark /> Save template
              </B>
              <B
                disabled={p.scenes.length === 1}
                onClick={() =>
                  confirm("Delete " + a.name + " and its audio cues?", () => {
                    edit({
                      scenes: p.scenes.filter((t) => t !== a),
                      audio: p.audio.filter((c) => c.scene !== a.id),
                    });
                    seek(startOf(p, Math.min(n, p.scenes.length - 2)));
                  })
                }
              >
                <Trash2 /> Delete
              </B>
            </Pop>
          </div>
        ))}
        <B className="addScene" onClick={() => addScene()}>
          <Plus /> Add scene
        </B>
      </div>
    </>
  );
}
function Media() {
  const {
    assets,
    upload,
    l,
    add,
    change,
    scene,
    show,
    p,
    edit,
    refresh,
    assist,
    confirm,
  } = useStudio();
  const [q, set] = useState("");
  const [asset, choose] = useState<Asset>();
  const list = assets.filter((a) =>
    a.name.toLowerCase().includes(q.toLowerCase()),
  );
  function use(a: Asset) {
    if (a.kind === "audio") {
      addCue(a.src, a.name);
      return;
    }
    if (l && ["image", "video", "character"].includes(l.type))
      change({ src: a.src, type: a.kind });
    else add(layer(a.kind, a.src, a.name));
  }
  function addCue(src: string, name: string) {
    edit({ audio: [...p.audio, cue("music", src, name, lengthOf(p))] });
    show("Audio");
  }
  return (
    <>
      <B className="primary" onClick={() => upload((a) => choose(a))}>
        <Upload /> Import media
      </B>
      <input
        aria-label="Search media"
        placeholder="Search media…"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      {asset && (
        <>
          <Header title="Asset details">
            <B onClick={() => choose(undefined)}>Done</B>
          </Header>
          {asset.kind === "audio" ? (
            <audio controls src={asset.src} />
          ) : asset.kind === "video" ? (
            <video controls src={asset.src} />
          ) : (
            <img className="cover" src={asset.src} />
          )}
          {(["name", "license", "source", "prompt"] as const).map((k) => (
            <Input
              key={k}
              label={k}
              value={asset[k]}
              set={(v) => choose({ ...asset, [k]: v })}
            />
          ))}
          <B
            className="bordered"
            onClick={() =>
              api("assets", asset, "PUT")
                .then(() => refresh())
                .then(() => notice("Metadata saved"))
                .catch(notice)
            }
          >
            Save details
          </B>
          <B
            onClick={() =>
              upload((a) => {
                if (a.kind !== asset.kind)
                  return notice("Select the same file type");
                confirm("Replace all uses in this project?", () =>
                  edit(replaceSource(p, asset.src, a.src)),
                );
              })
            }
          >
            <FolderInput /> Relink in project
          </B>
          <hr />
        </>
      )}
      {!list.length && (
        <p>
          {q
            ? "No matching assets."
            : "Import images, video or audio from this computer. Files stay local."}
        </p>
      )}
      {list.map((a) => (
        <div className="tile" key={a.src}>
          <B className="start" onClick={() => choose(a)}>
            {a.kind === "image" ? (
              <img className="mini" src={a.src} />
            ) : a.kind === "audio" ? (
              <Music />
            ) : (
              <Play />
            )}
            <span className="truncate">{a.name}</span>
          </B>
          {a.missing ? (
            <p>File missing · open details to relink</p>
          ) : (
            <div className="row">
              <B onClick={() => use(a)}>
                {l?.src && a.kind !== "audio" ? "Replace" : "Add"}
              </B>
              {a.kind === "image" && (
                <>
                  <B onClick={() => scene({ background: a.src, style: "" })}>
                    Backdrop
                  </B>
                  <B
                    tip="Save character"
                    onClick={() => {
                      edit({
                        characters: [
                          ...p.characters,
                          layer("character", a.src, a.name),
                        ],
                      });
                      show("Characters");
                    }}
                  >
                    <UserRound />
                  </B>
                </>
              )}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
function Styles() {
  const { p, s, edit, scene, upload, assist, confirm } = useStudio();
  const [id, set] = useState("");
  const a = p.styles.find((a) => a.id === id);
  function update(b: Partial<Style>) {
    edit(
      { styles: p.styles.map((x) => (x === a ? { ...x, ...b } : x)) },
      "style" + Object.keys(b)[0],
    );
  }
  function add(v?: Style) {
    const x = v
      ? { ...v, id: uid(), name: v.name + " copy" }
      : {
          id: uid(),
          name: "New style",
          background: s.background,
          colors: ["#fff9ed", "#57445e", "#e47a50"],
          description: "",
          guidance: "",
          source: "",
          font: "Georgia" as const,
        };
    edit({ styles: [...p.styles, x] });
    set(x.id);
  }
  function apply(a: Style, t: Scene) {
    return {
      ...t,
      style: a.id,
      background: a.background,
      layers: t.layers.map((l) =>
        l.type === "text" ? { ...l, font: a.font } : l,
      ),
    };
  }
  if (a)
    return (
      <>
        <B onClick={() => set("")}>All styles</B>
        <Input
          label="Style name"
          value={a.name}
          set={(name) => update({ name })}
        />
        <div
          className="cover"
          style={{
            background: a.background.startsWith("#")
              ? a.background
              : 'center/cover url("' + a.background + '")',
          }}
        />
        <B
          className="bordered"
          onClick={() =>
            upload((x) =>
              x.kind === "image"
                ? update({ background: x.src })
                : notice("Select an image"),
            )
          }
        >
          Upload artwork
        </B>
        <Input
          label="Solid background"
          type="color"
          value={a.background.startsWith("#") ? a.background : "#323248"}
          set={(background) => update({ background })}
        />
        <Select
          label="Typography"
          value={a.font}
          options={fonts}
          set={(font) => update({ font })}
        />
        <div className="row">
          {a.colors.map((c, i) => (
            <input
              aria-label={"Palette " + (i + 1)}
              key={i}
              type="color"
              value={c}
              onChange={(e) =>
                update({
                  colors: a.colors.map((v, j) =>
                    j === i ? e.target.value : v,
                  ),
                })
              }
            />
          ))}
        </div>
        {(["description", "guidance", "source"] as const).map((k) => (
          <Area
            label={k}
            key={k}
            value={a[k]}
            set={(v) => update({ [k]: v })}
          />
        ))}
        <B className="primary" onClick={() => scene(apply(a, s))}>
          Apply to scene
        </B>
        <B
          className="bordered"
          onClick={() =>
            confirm("Apply artwork and fonts to every scene?", () =>
              edit({ scenes: p.scenes.map((t) => apply(a, t)) }),
            )
          }
        >
          Apply to video
        </B>
        <div className="row">
          <B
            tip="AI Assist"
            onClick={() => assist({ group: "styles", id: a.id })}
          >
            <Sparkles />
          </B>
          <B
            tip="Edit style data"
            onClick={() => assist({ group: "styles", id: a.id }, true)}
          >
            <CodeXml />
          </B>
          <B tip="Duplicate" onClick={() => add(a)}>
            <Copy />
          </B>
          <B
            tip="Delete style"
            onClick={() =>
              confirm("Delete style? Existing artwork will stay.", () =>
                edit({
                  styles: p.styles.filter((t) => t !== a),
                  scenes: p.scenes.map((t) =>
                    t.style === a.id ? { ...t, style: "" } : t,
                  ),
                  templates: p.templates.map((t) =>
                    t.style === a.id ? { ...t, style: "" } : t,
                  ),
                }),
              )
            }
          >
            <Trash2 />
          </B>
        </div>
      </>
    );
  return (
    <>
      <B className="bordered" onClick={() => add()}>
        <Plus /> New style
      </B>
      {p.styles.map((a) => (
        <div
          className={"tile " + (a.id === s.style ? "active" : "")}
          key={a.id}
        >
          <button
            className="cover"
            style={{
              background: a.background.startsWith("#")
                ? a.background
                : 'center/cover url("' + a.background + '")',
            }}
            aria-label={"Apply " + a.name}
            onClick={() => scene(apply(a, s))}
          />
          <div className="row">
            <strong className="grow truncate">{a.name}</strong>
            {a.colors.slice(0, 4).map((c, i) => (
              <i key={i} style={{ background: c }} />
            ))}
            <B onClick={() => set(a.id)}>Edit</B>
          </div>
        </div>
      ))}
    </>
  );
}
function Characters() {
  const { p, edit, add, upload, assist, confirm } = useStudio();
  return (
    <>
      <B
        className="bordered"
        onClick={() =>
          upload((a) =>
            a.kind === "image"
              ? edit({
                  characters: [
                    ...p.characters,
                    layer("character", a.src, a.name),
                  ],
                })
              : notice("Choose a PNG, JPEG or WebP image"),
          )
        }
      >
        <Upload /> Import character
      </B>
      {p.characters.map((a) => (
        <div className="tile" key={a.id}>
          <button
            aria-label={"Place " + a.name}
            className="cover checked"
            onClick={() => add({ ...a, id: uid() })}
          >
            <img src={a.src} alt="" />
          </button>
          <Input
            label="Character"
            value={a.name}
            set={(name) =>
              edit(
                {
                  characters: p.characters.map((c) =>
                    c === a ? { ...c, name } : c,
                  ),
                },
                "rename",
              )
            }
          />
          <div className="row">
            <B onClick={() => add({ ...a, id: uid() })}>Place</B>
            <B
              tip="AI Assist"
              onClick={() => assist({ group: "characters", id: a.id })}
            >
              <Sparkles />
            </B>
            <B
              tip="Duplicate"
              onClick={() =>
                edit({
                  characters: [
                    ...p.characters,
                    { ...a, id: uid(), name: a.name + " copy" },
                  ],
                })
              }
            >
              <Copy />
            </B>
            <B
              tip="Delete character"
              onClick={() =>
                confirm("Remove character from library?", () =>
                  edit({ characters: p.characters.filter((c) => c !== a) }),
                )
              }
            >
              <Trash2 />
            </B>
          </div>
        </div>
      ))}
    </>
  );
}
function Motion() {
  const { p, s, l, change, edit, select, play, seek, i, assist, confirm } =
    useStudio();
  const [id, set] = useState("");
  const a = p.presets.find((x) => x.id === id);
  function update(patch: Partial<Preset>) {
    edit(
      { presets: p.presets.map((t) => (t === a ? { ...t, ...patch } : t)) },
      "preset" + Object.keys(patch)[0],
    );
  }
  return (
    <>
      <Select
        label="Target layer"
        options={[
          ["", "Choose a layer"],
          ...s.layers.map((x) => [x.id, x.name] as [string, string]),
        ]}
        value={l?.id ?? ""}
        set={select}
      />
      {a ? (
        <>
          <B onClick={() => set("")}>All presets</B>
          <Input label="Name" value={a.name} set={(name) => update({ name })} />
          <Num
            label="Intensity"
            max={2}
            value={a.intensity}
            set={(intensity) => update({ intensity })}
          />
          {a.kind === "motion" && (
            <>
              <Select
                label="Easing"
                options={["linear", "ease-out", "ease-in-out"]}
                value={a.easing}
                set={(easing) => update({ easing })}
              />
              <div className="pair">
                <Num
                  label="Duration"
                  min={0.1}
                  value={a.duration}
                  set={(duration) => update({ duration })}
                />
                <Num
                  label="Delay"
                  value={a.delay}
                  set={(delay) => update({ delay })}
                />
              </div>
              <Check
                label="Loop"
                value={a.loop}
                set={(loop) => update({ loop })}
              />
            </>
          )}
          {a.action === "Keyframes" && <div className="stack">
          <Header title="Keyframes"><Tip>Time is the fraction of the animation from 0 to 1. Position offsets are percentages of the canvas. Scale 1 keeps the original size.</Tip></Header>
          {a.frames.map((f,n)=><details key={n}><summary>Frame {n+1} · {Math.round(f.time*100)}%</summary>
          <div className="pair">{(["time","x","y","scale","rotation","opacity"] as const).map(k=>
          <Num label={k} key={k} value={f[k]} step={["time","scale","opacity"].includes(k)?.05:1} min={k==="time"?(n?a.frames[n-1].time+.001:0):k==="scale"?.01:k==="opacity"?0:-360}
          max={k==="time"?(n===a.frames.length-1?1:a.frames[n+1].time-.001):k==="opacity"?1:k==="scale"?8:360}
          set={v=>update({frames:a.frames.map((item,i)=>i===n?{...item,[k]:v}:item)})}/>)}</div>
          <B disabled={a.frames.length<2} onClick={()=>update({frames:a.frames.filter(t=>t!==f)})}>Remove frame</B></details>)}
          <B className="bordered" onClick={()=>{
          const points=[0,...a.frames.map(f=>f.time),1];let widest=0,at=.5
          points.slice(1).forEach((v,j)=>{if(v-points[j]>widest){widest=v-points[j];at=(v+points[j])/2}})
          update({frames:[...a.frames,{time:at,x:0,y:0,scale:1,rotation:0,opacity:1}].sort((a,b)=>a.time-b.time)})
          }}><Plus/> Add keyframe</B>
          </div>}
          <B
            className="primary"
            disabled={!l}
            onClick={() => {
              change({ [a.kind]: a.id });
              seek(startOf(p, i));
              play(true);
            }}
          >
            Apply & play
          </B>
          <div className="row">
            <B
              tip="AI Assist"
              onClick={() => assist({ group: "presets", id: a.id })}
            >
              <Sparkles />
            </B>
            <B
              tip="Edit preset JSON"
              onClick={() => assist({ group: "presets", id: a.id }, true)}
            >
              <CodeXml />
            </B>
            <B
              tip="Duplicate"
              onClick={() => {
                const id = uid();
                edit({
                  presets: [...p.presets, { ...a, id, name: a.name + " copy" }],
                });
                set(id);
              }}
            >
              <Copy />
            </B>
            <B
              tip="Delete preset"
              onClick={() =>
                confirm("Remove this preset and unassign it?", () => {
                  const reset = (l: Layer) =>
                    l[a.kind] === a.id ? { ...l, [a.kind]: "" } : l;
                  const clear = (s: Scene) => ({
                    ...s,
                    layers: s.layers.map(reset),
                  });
                  edit({
                    presets: p.presets.filter((x) => x !== a),
                    scenes: p.scenes.map(clear),
                    templates: p.templates.map(clear),
                    characters: p.characters.map(reset),
                  });
                })
              }
            >
              <Trash2 />
            </B>
          </div>
        </>
      ) : (
        <>
          {(["motion", "effect"] as const).map((k) => (
            <div key={k}>
              <Header title={k === "motion" ? "Animations" : "Effects"} />
              {p.presets
                .filter((t) => t.kind === k)
                .map((a) => (
                  <div
                    className={
                      "row preset " + (l?.[k] === a.id ? "active" : "")
                    }
                    key={a.id}
                  >
                    <B
                      className="grow start"
                      disabled={!l}
                      onClick={() => {
                        change({ [k]: a.id });
                        seek(startOf(p, i));
                        play(true);
                      }}
                    >
                      <Play />
                      {a.name}
                    </B>
                    <B onClick={() => set(a.id)}>Edit</B>
                  </div>
                ))}
            </div>
          ))}
        </>
      )}
    </>
  );
}
function cue(
  kind: Cue["kind"],
  src: string,
  name: string,
  duration: number,
): Cue {
  return {
    id: uid(),
    kind,
    name,
    src,
    duration,
    scene: "",
    trim: 0,
    start: 0,
    volume: 0.8,
    fade: 0,
    muted: false,
    loop: false,
    prompt: {},
  };
}
const prompts = {
  music: [
    "Genre",
    "Mood",
    "Tempo",
    "Instruments",
    "Energy arc",
    "Intro / outro",
    "Vocals",
    "Era",
    "Dynamics",
    "Exclusions",
  ],
  voice: [
    "Language",
    "Accent",
    "Identity",
    "Age",
    "Gender",
    "Pitch",
    "Timbre",
    "Pace",
    "Energy",
    "Emotion",
    "Delivery",
    "Pronunciation",
    "Pauses",
    "Emphasis",
    "Recording texture",
    "Script",
  ],
  sound: [
    "Category",
    "Material",
    "Action",
    "Distance",
    "Space",
    "Intensity",
    "Timing",
  ],
};
function Audio() {
  const {solo,setSolo,
    s,
    p,
    edit,
    scene,
    voices,
    upload,
    focus,
    setFocus,
    assist,
    confirm,
  } = useStudio();
  const a = p.audio.find((t) => t.id === focus);
  function update(b: Partial<Cue>) {
    edit(
      { audio: p.audio.map((t) => (t === a ? { ...t, ...b } : t)) },
      "audio" + Object.keys(b)[0],
    );
  }
  if (a)
    return (
      <>
        <B onClick={() => setFocus("")}>All tracks</B>
        <Input
          label="Track name"
          value={a.name}
          set={(name) => update({ name })}
        />
        {a.src && <audio controls src={a.src} />}
        <B
          className="bordered"
          onClick={() =>
            upload((t) =>
              t.kind === "audio"
                ? update({ src: t.src })
                : notice("Choose an audio file"),
            )
          }
        >
          <Upload /> {a.src ? "Replace audio" : "Attach audio"}
        </B>
        <Select
          label="Type"
          options={["music", "voice", "sound"]}
          value={a.kind}
          set={(kind) => update({ kind })}
        />
        <Select
          label="Attach to"
          options={[
            ["", "Whole video"],
            ...p.scenes.map((x) => [x.id, x.name] as [string, string]),
          ]}
          value={a.scene}
          set={(scene) => update({ scene })}
        />
        <div className="pair">
          {(["start", "trim", "duration", "fade", "volume"] as const).map(
            (k) => (
              <Num
                key={k}
                label={k}
                min={k === "duration" ? 0.1 : 0}
                max={k === "volume" ? 2 : 3600}
                value={a[k]}
                set={(v) => update({ [k]: v })}
              />
            ),
          )}
        </div>
        <div className="row">
          <Check label="Loop" value={a.loop} set={(loop) => update({ loop })} />
          <Check
            label="Mute"
            value={a.muted}
            set={(muted) => update({ muted })}
          />
        </div>
        <Check value={a.id===solo} label="Solo in preview" set={v=>setSolo(v?a.id:"")}/>
        <details>
          <summary>Prompt composer</summary>
          <div className="stack">
            {prompts[a.kind].map((k) => (
              <Input
                key={k}
                label={k}
                value={a.prompt[k] ?? ""}
                set={(v) => update({ prompt: { ...a.prompt, [k]: v } })}
              />
            ))}
          </div>
        </details>
        <B
          className="bordered"
          onClick={() =>
            copy(
              "Create " +
                a.duration +
                " seconds of " +
                a.kind +
                " for " +
                p.name +
                ". " +
                Object.entries(a.prompt)
                  .map(([k, v]) => k + " — " + v)
                  .join(". "),
            )
          }
        >
          Copy audio prompt
        </B>
        <div className="row">
          <B onClick={() => assist({ group: "audio", id: a.id })}>
            <Sparkles /> AI Assist
          </B>
          <B
            tip="Duplicate track"
            onClick={() =>
              edit({
                audio: [
                  ...p.audio,
                  { ...a, id: uid(), name: a.name + " copy" },
                ],
              })
            }
          >
            <Copy />
          </B>
          <B
            tip="Delete cue"
            onClick={() =>
              confirm("Remove this cue?", () =>
                edit({ audio: p.audio.filter((t) => t !== a) }),
              )
            }
          >
            <Trash2 />
          </B>
        </div>
      </>
    );
  return (
    <>
      <Header title="Audio tracks">
        <Pop label="New cue" trigger={<Plus />}>
          {(["music", "voice", "sound"] as const).map((k) => (
            <B
              key={k}
              onClick={() => {
                const a = cue(k, "", "New " + k, lengthOf(p));
                edit({ audio: [...p.audio, a] });
                setFocus(a.id);
              }}
            >
              New {k} cue
            </B>
          ))}
        </Pop>
      </Header>
      {p.audio.map((t) => (
        <B key={t.id} className="bordered start" onClick={() => setFocus(t.id)}>
          <Music />
          {t.name}
        </B>
      ))}
      <B
        className="bordered"
        onClick={() =>
          upload((a) => {
            if (a.kind !== "audio") return notice("Select an audio file");
            const c = cue("music", a.src, a.name, lengthOf(p));
            edit({ audio: [...p.audio, c] });
            setFocus(c.id);
          })
        }
      >
        <Upload /> Import audio
      </B>
      <hr />
      <Header title="Narration">
        <Tip>
          Windows speech is synthesized during export. Set a line for each
          scene.
        </Tip>
      </Header>
      <Check
        label="Use Windows speech"
        value={p.speech}
        set={(speech) => edit({ speech, voice: p.voice || voices[0] || "" })}
      />
      <Select
        label="Voice"
        value={p.voice}
        options={["", ...voices]}
        set={(voice) => edit({ voice })}
      />
      <Area
        label={"Script · " + s.name}
        value={s.voice}
        set={(voice) => scene({ voice })}
      />
      <Check
        label="Show captions"
        value={p.captions}
        set={(captions) => edit({ captions })}
      />
      <Area
        label="Scene caption"
        value={s.caption}
        set={(caption) => scene({ caption })}
      />
      <B onClick={() => scene({ caption: s.voice })}>
        Use narration as caption
      </B>
    </>
  );
}
export function Panels() {
  const { panel, add } = useStudio();
  return (
    <aside className="side">
      {panel === "Scenes" ? (
        <Scenes />
      ) : panel === "Library" ? (
        <div className="scroll pad stack" key="Library">
          <Library variant="panel" />
        </div>
      ) : (
        <>
          <div className="panelTitle">
            <h2>{panel}</h2>
          </div>
          <div className="scroll pad stack" key={panel}>
            {panel === "Media" ? (
              <Media />
            ) : panel === "Styles" ? (
              <Styles />
            ) : panel === "Characters" ? (
              <Characters />
            ) : panel === "Motion" ? (
              <Motion />
            ) : panel === "Audio" ? (
              <Audio />
            ) : (
              <>
                {(["text", "circle", "box"] as const).map((t, i) => (
                  <B className="bordered" key={t} onClick={() => add(layer(t))}>
                    {[<Type />, <Circle />, <Square />][i]} Add {t}
                  </B>
                ))}
              </>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
