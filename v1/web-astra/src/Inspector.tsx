import {
  Plus,
  Eye,
  EyeOff,
  Trash2,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  ChevronRight,
  SlidersHorizontal,
  CodeXml,
  Sparkles,
  MessagesSquare,
  GripVertical,
  Clock3,
  Clapperboard,
  ArrowLeft,
  Layers,
  WandSparkles,
  Blend,
  SquareDashed,
} from "lucide-react";
import {
  type Project,
  type Scene,
  type Layer,
  type Cue,
  type ElementKind,
  line,
} from "./model";
import { Icon, Num } from "./components";
import { layerIcon } from "./Timeline";
import { Listen, Workbench } from "./Workbench";
import { useState } from "react";
type Props = {
  p: Project;
  i: number;
  id: string;
  edit: (doc: Project, group?: boolean) => void;
  select: (id: string) => void;
  add: () => void;
  tab: string;
  setTab: (s: string) => void;
  preview: (doc: Project | null) => void;
  settings: () => void;
  browse: (kind: ElementKind) => void;
};
export function Inspector({
  p,
  i,
  id,
  edit,
  select,
  add,
  tab,
  setTab,
  preview,
  settings,
  browse,
}: Props) {
  const s = p.scenes[i],
    l = s.layers.find((x) => x.id === id),
    c = p.audio.find((x) => x.id === id);
  const [show, set] = useState(true);
  const scene = (patch: Partial<Scene>, group = true) =>
    edit(
      { ...p, scenes: p.scenes.map((x) => (x === s ? { ...s, ...patch } : x)) },
      group,
    );
  const layer = (patch: Partial<Layer>) =>
    scene({ layers: s.layers.map((x) => (x === l ? { ...x, ...patch } : x)) });
  const cue = (patch: Partial<Cue>) =>
    edit(
      { ...p, audio: p.audio.map((x) => (x === c ? { ...x, ...patch } : x)) },
      true,
    );
  function move(k: number, by: number) {
    const a = [...s.layers];
    a.splice(k + by, 0, ...a.splice(k, 1));
    scene({ layers: a }, false);
  }
  return (
    <aside className="inspector">
      <div className="inspect-tabs">
        {["Properties", "Code", "Prompt"].map((title, j) => {
          const Mark = [SlidersHorizontal, CodeXml, Sparkles][j];
          return (
            <button
              className={title === tab ? "active" : ""}
              key={title}
              onClick={() => setTab(title)}
            >
              <Mark />
              {title}
            </button>
          );
        })}
      </div>
      <div className="inspect-body" key={s.id + id}>
        {tab !== "Properties" ? (
          <Workbench
            key={s.id + id}
            p={p}
            i={i}
            id={l?.id || c?.id || ""}
            apply={edit}
            preview={preview}
            promptFirst={tab === "Prompt"}
            openSettings={settings}
          />
        ) : (
          <>
            <div className="section stack">
              <div className="row">
                <button
                  className="plain heading"
                  onClick={() => (l || c ? select("") : set(!show))}
                >
                  {l || c ? (
                    <ArrowLeft />
                  ) : show ? (
                    <ChevronDown />
                  ) : (
                    <ChevronRight />
                  )}
                  {l ? "Layer" : c ? "Audio" : "Scene"}
                </button>
                <span className="grow" />
                <Icon title="Edit motion code" onClick={() => setTab("Code")}>
                  <CodeXml />
                </Icon>
              </div>
              {l ? (
                <>
                  <label>
                    Name
                    <input
                      value={l.name}
                      onChange={(e) => layer({ name: e.target.value })}
                    />
                  </label>
                  {l.type === "text" && !l.code && (
                    <>
                      <label>
                        Text
                        <textarea
                          value={l.text}
                          onChange={(e) => layer({ text: e.target.value })}
                        />
                      </label>
                      <label>
                        Font
                        <select
                          value={l.font}
                          onChange={(e) =>
                            layer({ font: e.target.value as Layer["font"] })
                          }
                        >
                          {["Arial", "Georgia", "Impact"].map((f) => (
                            <option key={f}>{f}</option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}
                  <div className="pair">
                    {(["x", "y", "rotation", "size", "opacity"] as const).map(
                      (k) => (
                        <label key={k}>
                          {
                            {
                              x: "X (%)",
                              y: "Y (%)",
                              rotation: "Rotation (°)",
                              size: "Size (%)",
                              opacity: "Opacity",
                            }[k]
                          }
                          <Num
                            label={k}
                            min={
                              k === "size" ? 0.1 : k === "opacity" ? 0 : -200
                            }
                            max={
                              k === "opacity"
                                ? 1
                                : k === "rotation"
                                  ? 3600
                                  : 300
                            }
                            value={l[k]}
                            set={(v) => layer({ [k]: v })}
                          />
                        </label>
                      ),
                    )}
                    {!l.code && (
                      <label>
                        Color
                        <input
                          type="color"
                          value={l.color}
                          onChange={(e) => layer({ color: e.target.value })}
                        />
                      </label>
                    )}
                  </div>
                  {(["motion", "effect"] as const).map((k) => (
                    <label key={k}>
                      {k === "motion" ? "Animation" : "Effect"}
                      <div className="row">
                        <select
                          value={l[k]}
                          onChange={(e) => layer({ [k]: e.target.value })}
                        >
                          <option value="">None</option>
                          {p.presets
                            .filter((x) => x.kind === k)
                            .map((x) => (
                              <option value={x.id} key={x.id}>
                                {x.name}
                              </option>
                            ))}
                        </select>
                        <Icon
                          title={"Browse " + k}
                          onClick={() =>
                            browse(k === "motion" ? "animation" : "effect")
                          }
                        >
                          <Plus />
                        </Icon>
                      </div>
                    </label>
                  ))}
                  <div className="row">
                    <button
                      disabled={s.layers.at(-1) === l}
                      onClick={() => move(s.layers.indexOf(l), 1)}
                    >
                      <ArrowUp />
                      Raise
                    </button>
                    <button
                      disabled={s.layers[0] === l}
                      onClick={() => move(s.layers.indexOf(l), -1)}
                    >
                      <ArrowDown />
                      Lower
                    </button>
                    <Icon
                      title="Remove layer"
                      onClick={() => {
                        scene(
                          { layers: s.layers.filter((a) => a !== l) },
                          false,
                        );
                        select("");
                      }}
                    >
                      <Trash2 />
                    </Icon>
                  </div>
                </>
              ) : c ? (
                <>
                  <label>
                    Track
                    <input
                      value={c.name}
                      onChange={(e) => cue({ name: e.target.value })}
                    />
                  </label>
                  <Listen cue={c} />
                  <label>
                    Link to
                    <select
                      value={c.scene}
                      onChange={(e) => cue({ scene: e.target.value })}
                    >
                      <option value="">Whole video</option>
                      {p.scenes.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="pair">
                    {(
                      ["start", "duration", "trim", "fade", "volume"] as const
                    ).map((k) => (
                      <label key={k}>
                        {k}
                        <Num
                          label={k}
                          value={c[k]}
                          min={k === "duration" ? 0.1 : 0}
                          max={
                            k === "volume"
                              ? 2
                              : c.code && k === "duration"
                                ? 180
                                : 3600
                          }
                          set={(n) => cue({ [k]: n })}
                        />
                      </label>
                    ))}
                  </div>
                  <label className="row">
                    <input
                      type="checkbox"
                      checked={c.loop}
                      onChange={(e) => cue({ loop: e.target.checked })}
                    />
                    Loop audio
                  </label>
                </>
              ) : (
                show && (
                  <>
                    <label>
                      Scene name
                      <input
                        value={s.name}
                        onChange={(e) => scene({ name: e.target.value })}
                      />
                    </label>
                    <div className="pair">
                      <label>
                        Duration
                        <div className="combo">
                          <Clock3 />
                          <Num
                            label="Scene duration"
                            value={s.duration}
                            min={0.1}
                            set={(n) => scene({ duration: n })}
                          />
                          <span>s</span>
                        </div>
                      </label>
                      <label>
                        Transition
                        <select
                          value={s.transition}
                          onChange={(e) =>
                            scene({
                              transition: e.target.value as Scene["transition"],
                            })
                          }
                        >
                          {["Cut", "Fade", "Wipe"].map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label>
                      Background
                      <div className="row">
                        <div className="combo colorField grow">
                          <input
                            aria-label="Background color"
                            type="color"
                            value={
                              s.background.startsWith("#")
                                ? s.background
                                : "#000000"
                            }
                            onChange={(e) =>
                              scene({ background: e.target.value })
                            }
                          />
                          <span className="ell">
                            {s.background.toUpperCase()}
                          </span>
                        </div>
                        <button
                          className="soft"
                          title="Background program"
                          onClick={() => setTab("Code")}
                        >
                          <CodeXml />
                          {s.code ? "Code" : "Add code"}
                        </button>
                      </div>
                    </label>
                  </>
                )
              )}
            </div>
            {!c && (
              <div className="section layerList">
                <div className="row">
                  <h3>
                    <Layers /> Layers <small>{s.layers.length}</small>
                  </h3>
                  <span className="grow" />
                  <Icon title="Insert layer" onClick={add}>
                    <Plus />
                  </Icon>
                </div>
                {[...s.layers].reverse().map((x, k) => {
                  const Mark = layerIcon(x);
                  return (
                    <div
                      className={
                        "row layerRow tone" +
                        (k % 3) +
                        (l === x ? " active" : "")
                      }
                      key={x.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData("layer", x.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        const a = s.layers.findIndex(
                          (l) => l.id === e.dataTransfer.getData("layer"),
                        );
                        if (a !== -1) move(a, s.layers.indexOf(x) - a);
                      }}
                    >
                      <button
                        className="plain grow"
                        onClick={() => select(x.id)}
                      >
                        <GripVertical className="handle" />
                        <Mark />
                        <span className="ell">{x.name}</span>
                      </button>
                      <Icon
                        title={"Code for " + x.name}
                        onClick={() => {
                          select(x.id);
                          setTab("Code");
                        }}
                      >
                        <CodeXml />
                      </Icon>
                      <Icon
                        title={"Toggle " + x.name}
                        onClick={() =>
                          scene(
                            {
                              layers: s.layers.map((a) =>
                                a === x ? { ...a, hidden: !a.hidden } : a,
                              ),
                            },
                            false,
                          )
                        }
                      >
                        {x.hidden ? <EyeOff /> : <Eye />}
                      </Icon>
                    </div>
                  );
                })}
                {!s.layers.length && (
                  <button className="dashed" onClick={add}>
                    <Plus />
                    Add a layer
                  </button>
                )}
              </div>
            )}
            {!l && !c && (
              <>
                <div className="section stack extras">
                  <details>
                    <summary>Camera & art styles</summary>
                    <div className="stack">
                      <label>
                        Camera
                        <select
                          value={s.camera}
                          onChange={(e) =>
                            scene({ camera: e.target.value as Scene["camera"] })
                          }
                        >
                          {[
                            "Still",
                            "Push in",
                            "Pull out",
                            "Pan left",
                            "Pan right",
                          ].map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Primary style
                        <select
                          value={s.style}
                          onChange={(e) =>
                            scene({
                              style: e.target.value,
                              styles: s.styles.filter(
                                (x) => x !== e.target.value,
                              ),
                            })
                          }
                        >
                          <option value="">None</option>
                          {p.styles.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      {p.styles
                        .filter((a) => a.id !== s.style)
                        .map((a) => (
                          <label key={a.id} className="row">
                            <input
                              type="checkbox"
                              checked={s.styles.includes(a.id)}
                              onChange={(e) =>
                                scene({
                                  styles: e.target.checked
                                    ? [...s.styles, a.id]
                                    : s.styles.filter((v) => v !== a.id),
                                })
                              }
                            />
                            {a.name}
                          </label>
                        ))}
                      <button onClick={() => browse("style")}>
                        Browse styles
                      </button>
                    </div>
                  </details>
                  <details>
                    <summary>Dialogue & captions ({s.dialogue.length})</summary>
                    <div className="stack">
                      {s.dialogue.map((a, k) => (
                        <div className="stack review" key={a.id}>
                          {(
                            [
                              "speaker",
                              "text",
                              "direction",
                              "voice",
                              "start",
                            ] as const
                          ).map((f) => (
                            <label key={f}>
                              {f}
                              <input
                                value={a[f]}
                                type={f === "start" ? "number" : "text"}
                                onChange={(e) =>
                                  scene({
                                    dialogue: s.dialogue.map((d) =>
                                      d === a
                                        ? {
                                            ...a,
                                            [f]:
                                              f === "start"
                                                ? Math.max(0, +e.target.value)
                                                : e.target.value,
                                          }
                                        : d,
                                    ),
                                  })
                                }
                              />
                            </label>
                          ))}
                          <button
                            onClick={() =>
                              scene({
                                dialogue: s.dialogue.filter((d) => d !== a),
                              })
                            }
                          >
                            Remove line {k + 1}
                          </button>
                        </div>
                      ))}
                      <button
                        onClick={() =>
                          scene({ dialogue: [...s.dialogue, line()] })
                        }
                      >
                        Add line
                      </button>
                      <button onClick={() => browse("dialogue")}>
                        Browse & generate dialogue
                      </button>
                      <label>
                        Narration
                        <textarea
                          value={s.voice}
                          onChange={(e) => scene({ voice: e.target.value })}
                        />
                      </label>
                      <label>
                        Caption
                        <textarea
                          value={s.caption}
                          onChange={(e) => scene({ caption: e.target.value })}
                        />
                      </label>
                      <button
                        disabled={!s.dialogue.length}
                        onClick={() => {
                          const text = s.dialogue.map((l) => l.text).join(" ");
                          edit({
                            ...p,
                            captions: true,
                            speech: true,
                            scenes: p.scenes.map((a) =>
                              a === s ? { ...s, caption: text } : a,
                            ),
                          });
                        }}
                      >
                        Enable speech & copy to caption
                      </button>
                    </div>
                  </details>
                </div>
              </>
            )}
            <div className="section">
              <button className="ai-action" onClick={() => setTab("Prompt")}>
                <Sparkles />
                AI Assist
                <span className="grow" />
                <ChevronRight />
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
