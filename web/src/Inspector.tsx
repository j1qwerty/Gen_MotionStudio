import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  Blend,
  Camera,
  CheckCheck,
  WandSparkles,
  ChevronDown,
  ChevronRight,
  Clock3,
  CodeXml,
  Copy,
  Eye,
  EyeOff,
  Image as Pic,
  Layers3,
  Palette,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from "lucide-react";
import { uid, layer, line, type Layer, type Scene, type DialogueLine } from "./model";
import {
  B,
  Area,
  Input,
  F,
  Select,
  Num,
  Pop,
  Check,
  Tip,
  move,
  notice,
} from "./ui";
import { useStudio, cameras, transitions, fonts } from "./studio";
import { promptForDialogue } from "./libraryApi";
import { copy } from "./ui";
import { ModelPicker, type BackendChoice } from "./ai/ModelPicker";
import { ai, errText, type DialogueLineSuggestion } from "./ai/aiApi";

function DialogueEditor() {
  const { p, s, scene, open } = useStudio();
  const lines = s.dialogue || [];
  const setDialogue = (dialogue: DialogueLine[]) => scene({ dialogue });
  const update = (id: string, patch: Partial<DialogueLine>) =>
    setDialogue(lines.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const [choice, setChoice] = useState<BackendChoice>({ providerId: "", toolId: "", model: "" });
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNotes, setAiNotes] = useState("");
  const [suggested, setSuggested] = useState<DialogueLineSuggestion[]>([]);
  const [error, fail] = useState("");
  async function generateDialogue() {
    setAiBusy(true);
    fail("");
    setSuggested([]);
    try {
      const r = await ai.generateDialogue({
        project: p,
        sceneId: s.id,
        instructions: aiNotes || undefined,
        providerId: choice.providerId || undefined,
        toolId: choice.toolId || undefined,
        model: choice.model || undefined,
      });
      if (r.lines?.length) {
        setSuggested(r.lines);
        notice(r.lines.length + " lines proposed — review and add them below.");
      } else {
        fail(r.error || "The model reply contained no dialogue lines.");
      }
    } catch (e) {
      fail(errText(e));
    } finally {
      setAiBusy(false);
    }
  }
  function applySuggested() {
    const next = [
      ...lines,
      ...suggested.map((g) => {
        const d = line(g.text, g.speaker, g.start);
        d.direction = g.direction || "";
        return d;
      }),
    ];
    setDialogue(next);
    setSuggested([]);
    notice("Dialogue lines added to the scene.");
  }
  return (
    <>
      <hr />
      <Header title="Dialogue">
        <B
          tip="Generate lines with a configured LLM (Phase 3)"
          disabled={aiBusy}
          onClick={generateDialogue}
        >
          <WandSparkles />
        </B>
        <B
          tip="Add a spoken line"
          onClick={() =>
            setDialogue([...lines, line("New line", "Speaker", 0)])
          }
        >
          <Plus />
        </B>
        <B
          tip="Copy a dialogue generation prompt"
          onClick={async () => {
            try {
              const r = await promptForDialogue(p, s.id);
              copy(r.prompt);
              notice("Dialogue prompt copied");
            } catch (e) {
              notice(String(e));
            }
          }}
        >
          <Copy />
        </B>
      </Header>
      {!lines.length && (
        <p className="muted">Add, create, or generate spoken lines for this scene. Lines are spoken during export and burned in as captions when enabled.</p>
      )}
      <div className="stack dialogueAi">
        <div className="row wrap" style={{ alignItems: "center" }}>
          <ModelPicker stage="dialogue" value={choice} onChange={setChoice} onManage={() => open(choice.toolId ? "tools" : "ai")} compact />
          <B className="bordered" disabled={aiBusy} onClick={generateDialogue}>
            <WandSparkles /> {aiBusy ? "Generating…" : "Generate with AI"}
          </B>
          <small className="grow muted">Proposed lines are reviewed here first, then added.</small>
        </div>
        <Area
          label="Direction for the writer model (optional)"
          value={aiNotes}
          set={setAiNotes}
          rows={2}
          placeholder="e.g. two characters, playful tone, under 20 seconds total…"
        />
        {error && <p className="error" role="alert">{error}</p>}
        {suggested.length > 0 && (
          <div className="stack dialogueProposal">
            {suggested.map((g, i) => (
              <div key={i} className="dialogueRow">
                <strong>{g.speaker}</strong>
                <span>{g.text}</span>
                <small>{g.direction} · {Number(g.start).toFixed(1)}s</small>
              </div>
            ))}
            <div className="row">
              <B className="primary" onClick={applySuggested}><CheckCheck /> Add {suggested.length} lines</B>
              <B onClick={() => setSuggested([])}>Discard</B>
            </div>
          </div>
        )}
      </div>
      {lines.map((d) => (
        <div className="stack dialogueEdit" key={d.id}>
          <div className="row">
            <Input label="Speaker" value={d.speaker} set={(v) => update(d.id, { speaker: v })} />
            <Num
              label="Start"
              value={d.start}
              set={(v) => update(d.id, { start: v })}
              min={0}
              max={3600}
              unit="s"
            />
            <B
              tip="Remove line"
              onClick={() => setDialogue(lines.filter((a) => a.id !== d.id))}
            >
              <Trash2 />
            </B>
          </div>
          <Area label="Line" value={d.text} set={(v) => update(d.id, { text: v })} rows={2} />
          <Input label="Voice direction (tone, pace, emotion)" value={d.direction} set={(v) => update(d.id, { direction: v })} />
        </div>
      ))}
    </>
  );
}
export function Header({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="sectionHead">
      <h3>{title}</h3>
      <span className="grow" />
      {children}
    </div>
  );
}
export function LayerList() {
  const { p, s, l, scene, select, add, change, show, confirm, assist, open } =
    useStudio();
  return (
    <div className="stack">
      <Header title="Layers">
        <Pop label="Add layer" trigger={<Plus />}>
          {(["text", "box", "circle"] as const).map((k) => (
            <B key={k} onClick={() => add(layer(k))}>
              Add {k}
            </B>
          ))}
          <B onClick={() => show("Media")}>From media</B>
          <B onClick={() => show("Characters")}>From characters</B>
        </Pop>
      </Header>
      {!s.layers.length && <p>Add a layer to place text, shapes or artwork.</p>}
      {s.layers
        .map((a, i) => (
          <div
            key={a.id}
            className={"row layerRow " + (l === a ? "active" : "")}
          >
            <B className="grow start" onClick={() => select(a.id)}>
              {a.type === "text" ? <Type /> : <Pic />}
              <span className="truncate">{a.name}</span>
            </B>
            <B
              tip={a.hidden ? "Show layer" : "Hide layer"}
              onClick={() => change({ hidden: !a.hidden }, a.id)}
            >
              {a.hidden ? <EyeOff /> : <Eye />}
            </B>
            <B
              tip="Raise layer"
              disabled={i === s.layers.length - 1}
              onClick={() => scene({ layers: move(s.layers, i, i + 1) })}
            >
              <ArrowUp />
            </B>
            <B
              tip="Lower layer"
              disabled={!i}
              onClick={() => scene({ layers: move(s.layers, i, i - 1) })}
            >
              <ArrowDown />
            </B>
          </div>
        ))
        .reverse()}
      {l && (
        <>
          <hr />
          <Header title="Layer properties">
            <B
              tip="Edit layer JSON"
              onClick={() => assist({ group: "layers", id: l.id }, true)}
            >
              <CodeXml />
            </B>
            <B
              tip="Duplicate layer"
              onClick={() =>
                add({
                  ...l,
                  id: uid(),
                  name: l.name + " copy",
                  x: Math.min(100, l.x + 3),
                })
              }
            >
              <Copy />
            </B>
            <B
              tip="Delete layer"
              onClick={() =>
                confirm("Delete " + l.name + "?", () => {
                  scene({ layers: s.layers.filter((a) => a !== l) });
                  select("");
                })
              }
            >
              <Trash2 />
            </B>
          </Header>
          <Input
            label="Layer name"
            value={l.name}
            set={(name) => change({ name })}
          />
          {l.type==="character" && l.code?.includes("get('wink'")&&
            <Check label="Wink pose" value={!!l.wink} set={wink=>change({wink})}/>}
          {l.type==="character" && l.code?.startsWith("# MotionStudio rig ")&&
            <B className="bordered" onClick={()=>open("rig")}>Edit skeleton & motion</B>}
          {l.type === "text" && (
            <>
              <Area
                label="Text"
                value={l.text}
                set={(text) => change({ text })}
                rows={2}
              />
              <Select
                label="Font"
                value={l.font}
                options={fonts}
                set={(font) => change({ font })}
              />
            </>
          )}
          {["text", "circle", "box"].includes(l.type) ? (
            <Input
              label="Color"
              value={l.color}
              type="color"
              set={(color) => change({ color })}
            />
          ) : (
            <B className="bordered" onClick={() => show("Media")}>
              Replace from media
            </B>
          )}
          <div className="pair">
            {(["x", "y", "size", "rotation", "opacity"] as const).map((k) => (
              <Num
                key={k}
                label={k[0].toUpperCase() + k.slice(1)}
                value={l[k]}
                set={(v) => change({ [k]: v })}
                min={k === "rotation" ? -360 : k === "size" ? 0.1 : 0}
                max={
                  k === "opacity"
                    ? 1
                    : k === "rotation"
                      ? 360
                      : k === "size"
                        ? 300
                        : 100
                }
                step={k === "opacity" ? 0.05 : 1}
              />
            ))}
          </div>
          {(["motion", "effect"] as const).map((k) => (
            <Select
              key={k}
              label={k === "motion" ? "Animation" : "Effect"}
              value={l[k]}
              options={[
                ["", "None"],
                ...p.presets
                  .filter((a) => a.kind === k)
                  .map((a) => [a.id, a.name] as [string, string]),
              ]}
              set={(v) => change({ [k]: v })}
            />
          ))}
          <B
            className="bordered"
            onClick={() => assist({ group: "layers", id: l.id })}
          >
            <Sparkles /> Assist with layer
          </B>
        </>
      )}
    </div>
  );
}
export function Inspector() {
  const { p, s, l, i, scene, edit, assist, select, show, upload, open } =
    useStudio();
  const [layers, tab] = useState(false);
  const visible = !!l || layers;
  const style = p.styles.find((a) => a.id === s.style);
  function styleScene(id: string) {
    const a = p.styles.find((u) => u.id === id);
    scene(
      a
        ? {
            style: id,
            background: a.background,
            layers: s.layers.map((t) =>
              t.type === "text" ? { ...t, font: a.font } : t,
            ),
          }
        : { style: "" },
    );
  }
  return (
    <aside className="inspector">
      <div className="tabs">
        <B
          className={!visible ? "current" : ""}
          onClick={() => {
            select("");
            tab(false);
          }}
        >
          Scene
        </B>
        <B className={visible ? "current" : ""} onClick={() => tab(true)}>
          Layers <small>{s.layers.length}</small>
        </B>
        <span className="grow" />
        <B tip="Edit JSON" onClick={() => assist(undefined, true)}>
          <CodeXml />
        </B>
      </div>
      <div className="scroll pad" key={s.id}>
        {visible ? (
          <LayerList />
        ) : (
          <div className="stack">
            <Header title={"Scene " + String(i + 1).padStart(2, "0")}>
              <B
                tip="Save as template"
                onClick={() => {
                  edit({ templates: [...p.templates, cloneScene(s)] });
                  notice("Saved to scene templates");
                }}
              >
                <Save />
              </B>
            </Header>
            <Input
              label="Name"
              value={s.name}
              set={(name) => scene({ name })}
            />
            <div className="setting">
              <span>
                <Clock3 /> Duration
              </span>
              <Num
                label="Duration"
                value={s.duration}
                set={(duration) => scene({ duration })}
                min={0.5}
                max={300}
                unit="s"
              />
            </div>
            <hr />
            <Header title="Appearance" />
            <div className="setting">
              <span>
                <Palette /> Art style
              </span>
              <select
                aria-label="Art style"
                value={style?.id ?? ""}
                onChange={(e) => styleScene(e.target.value)}
              >
                <option value="">Custom</option>
                {p.styles.map((a) => (
                  <option value={a.id} key={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="setting">
              <span>
                <Palette /> Mix styles
              </span>
              <select
                aria-label="Secondary art style"
                value={(s.styles || [])[0] || ""}
                onChange={(e) =>
                  scene({ styles: e.target.value ? [e.target.value] : [] })
                }
              >
                <option value="">Single style</option>
                {p.styles
                  .filter((a) => a.id !== s.style)
                  .map((a) => (
                    <option value={a.id} key={a.id}>
                      + {a.name}
                    </option>
                  ))}
              </select>
            </div>
            <F label="Background">
              <div className="bgPick">
                <div
                  className="bgSample"
                  style={{
                    background: s.background.startsWith("#")
                      ? s.background
                      : 'url("' + s.background + '") center / cover',
                  }}
                />
                <B className="grow" onClick={() => show("Media")}>
                  Change
                </B>
                <Pop label="Background options" trigger={<ChevronDown />}>
                  <B
                    onClick={() =>
                      upload((a) => {
                        if (a.kind === "image")
                          scene({ background: a.src, style: "" });
                        else notice("Choose a still image");
                      })
                    }
                  >
                    <Upload /> Upload image
                  </B>
                  <B
                    onClick={() => scene({ background: "#323248", style: "" })}
                  >
                    Use solid color
                  </B>
                  <B onClick={() => show("Styles")}>Browse styles</B>
                </Pop>
              </div>
              {s.background.startsWith("#") && (
                <input
                  type="color"
                  aria-label="Background color"
                  value={s.background}
                  onChange={(e) => scene({ background: e.target.value })}
                />
              )}
            </F>
            <hr />
            <Header title="Motion" />
            <div className="setting">
              <span>
                <Camera /> Camera
              </span>
              <Select
                label="Camera"
                options={cameras}
                value={s.camera}
                set={(camera) => scene({ camera })}
              />
            </div>
            <div className="setting">
              <span>
                <Blend /> Transition
              </span>
              <Select
                label="Transition"
                options={transitions}
                value={s.transition}
                set={(transition) => scene({ transition })}
              />
            </div>
            <DialogueEditor />
            <hr />
            <Header title="Scene prompt">
              <B
                className="accent"
                tip="AI Assist for scene"
                onClick={() => assist({ group: "scenes", id: s.id })}
              >
                <Sparkles />
              </B>
            </Header>
            <textarea
              rows={4}
              aria-label="Scene prompt"
              placeholder="Describe the composition and movement…"
              value={s.prompt}
              onChange={(e) => scene({ prompt: e.target.value })}
            />
            <B className="bordered" onClick={() => show("Audio")}>
              <AudioLines /> Voice & captions <ChevronRight />
            </B>
            <B onClick={() => open("settings")}>Project settings</B>
          </div>
        )}
      </div>
    </aside>
  );
}
export function cloneScene(s: Scene): Scene {
  return {
    ...structuredClone(s),
    id: uid(),
    layers: s.layers.map((a) => ({ ...a, id: uid() })),
    dialogue: (s.dialogue || []).map((d) => ({ ...d, id: uid() })),
    styles: [...(s.styles || [])],
  };
}
