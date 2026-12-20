import { useEffect, useMemo, useState } from "react";
import { Copy, Sparkles, WandSparkles, FileText } from "lucide-react";
import { useStudio, stamp } from "./studio";
import { B, Area, Select, api, copy, notice } from "./ui";
import { useAutoPrompt, promptForMaster, promptForScene, promptForDialogue, createElement } from "./libraryApi";
import { PaletteGen, paletteCardCode } from "./Library";
import { lengthOf, clock, startOf } from "./model";

/** Video mode: prompt-builder only (studio-prompt.md REQ MODE-3). */
export default function VideoMode() {
  const { p, s, i, scene, edit, open, confirm, seek } = useStudio();
  const [gen, openGen] = useState(false);
  const [tab, setTab] = useState<"master" | "scene" | "dialogue">("master");
  const [instructions, setInstructions] = useState("");

  // REQ PROMPT-2/3: the master prompt regenerates live from selections.
  const master = useAutoPrompt([p, instructions], () =>
    promptForMaster(p, instructions).then((r) => r.prompt),
  );
  const scenePrompt = useAutoPrompt([p, s, instructions], () =>
    promptForScene(p, s.id, instructions).then((r) => r.prompt),
  );
  const dialoguePrompt = useAutoPrompt([p, s], () =>
    promptForDialogue(p, s.id, "").then((r) => r.prompt),
  );

  const styleOptions = useMemo(
    () => ([["", "— no style —"] as [string, string], ...p.styles.map((a: any) => [a.id, a.name] as [string, string])] as [string, string][]),
    [p.styles],
  );

  return (
    <div className="modePage videoMode">
      <header className="modeHead">
        <div>
          <h2>Video mode · prompt builder</h2>
          <p className="muted">
            Compose selections, review the assembled master prompt, then copy it to any external motion tool.
            {master.changed && <span className="badge changed"> prompt changed — re-copy</span>}
          </p>
        </div>
        <div className="row wrap">
          <B className="bordered" onClick={() => openGen(true)}><WandSparkles /> Generate palette</B>
          <B className="bordered" onClick={() => { copy(master.text); notice("Master prompt copied"); }}>
            <Copy /> Copy master prompt
          </B>
          <B className="primary" onClick={() => { copy(master.text); notice("Master prompt copied"); }}>
            <Sparkles /> Copy for AI tool
          </B>
        </div>
      </header>
      <div className="videoGrid">
        <section className="stack videoLeft">
          <h3>Project</h3>
          <div className="kv">
            <span>Format</span><strong>{p.width}×{p.height} · {p.fps} fps</strong>
            <span>Duration</span><strong>{clock(lengthOf(p))}</strong>
            <span>Scenes</span><strong>{p.scenes.length}</strong>
            <span>Captions</span><strong>{p.captions ? "burned in" : "off"}</strong>
            <span>Narration</span><strong>{p.voice || p.scenes.some((a: any) => a.voice) ? "on" : "off"}</strong>
          </div>
          <h3>Scene {i + 1} · {s.name}</h3>
          <div className="stack">
            <Select
              label="Primary art style"
              value={s.style}
              options={styleOptions}
              set={(v: string) => scene({ style: v })}
            />
            <Select
              label="Secondary art style (mix)"
              value={(s.styles || [])[0] || ""}
              options={styleOptions}
              set={(v: string) => scene({ styles: v ? [v] : [] })}
            />
            <div className="kv">
              <span>Duration</span>
              <strong>{s.duration}s</strong>
              <span>Camera</span>
              <strong>{s.camera}</strong>
              <span>Transition</span>
              <strong>{s.transition}</strong>
              <span>Dialogue lines</span>
              <strong>{(s.dialogue || []).length}</strong>
            </div>
            <Area
              label="Scene narration (voice)"
              value={s.voice}
              set={(v: string) => scene({ voice: v })}
              rows={2}
            />
          </div>
          <h3>Scene list</h3>
          <ol className="videoScenes">
            {p.scenes.map((a: any, n: number) => (
              <li key={a.id} className={n === i ? "active" : ""} onClick={() => seek(startOf(p, n))}>
                <strong>{a.name}</strong>
                <small>{a.duration}s · {a.camera} · {(a.dialogue || []).length} lines</small>
              </li>
            ))}
          </ol>
          <p className="muted small">
            Open the <button className="linkLike" onClick={() => open("settings")}>project settings</button> to change format, narration voice and captions.
          </p>
        </section>
        <section className="stack videoRight">
          <div className="tabs">
            {([["master", "Master prompt"], ["scene", "Scene prompt"], ["dialogue", "Dialogue prompt"]] as const).map(([k, label]) => (
              <B key={k} className={tab === k ? "current" : ""} onClick={() => setTab(k as any)}>
                {label}
              </B>
            ))}
          </div>
          {tab === "master" && (
            <>
              <Area label="Extra instructions (optional)" value={instructions} set={setInstructions} rows={2} />
              <pre className="promptDoc">{master.text || "Assembling master prompt…"}</pre>
              <div className="row">
                <B className="primary" onClick={() => { copy(master.text); notice("Master prompt copied"); }}>
                  <Copy /> Copy master prompt
                </B>
                {master.changed && <span className="badge changed">changed</span>}
                <small className="grow muted">{master.text.length} characters</small>
              </div>
            </>
          )}
          {tab === "scene" && (
            <>
              <p className="muted">Scene prompt for “{s.name}” — selections, timing, dialogue and transitions included.</p>
              <pre className="promptDoc">{scenePrompt.text || "Building scene prompt…"}</pre>
              <div className="row">
                <B className="primary" onClick={() => { copy(scenePrompt.text); notice("Scene prompt copied"); }}>
                  <Copy /> Copy scene prompt
                </B>
              </div>
            </>
          )}
          {tab === "dialogue" && (
            <>
              <p className="muted">Ask an AI tool to write dialogue lines for this scene; import the result in the scene inspector.</p>
              <pre className="promptDoc">{dialoguePrompt.text || "Building dialogue prompt…"}</pre>
              <div className="row">
                <B className="primary" onClick={() => { copy(dialoguePrompt.text); notice("Dialogue prompt copied"); }}>
                  <Copy /> Copy dialogue prompt
                </B>
              </div>
            </>
          )}
          <div className="perElement">
            <h3>Per-element prompts</h3>
            <p className="muted small">
              Every element in the library carries its own prompt and code. Open the Library panel to copy them for
              characters, styles, animations, effects and sounds.
            </p>
            <div className="row wrap">
              <B className="bordered" onClick={() => open("library")}><FileText /> Open library</B>
            </div>
          </div>
        </section>
      </div>
      {gen && (
        <PaletteGen
          onClose={() => openGen(false)}
          onUse={(colors, name) => {
            confirm("Apply palette “" + name + "” to the current scene style?", () => {
              const styles = structuredClone(p.styles);
              const target = styles.find((a: any) => a.id === s.style);
              if (target) {
                target.colors = colors;
                edit({ styles });
              } else {
                edit({ styles: [...styles, { id: "pal" + Date.now().toString(36), name, description: "", background: colors[3] || "#F4EDDF", colors, font: "Georgia", guidance: "", source: "Palette generator" }] as any });
                scene({ style: "pal" + Date.now().toString(36) } as any);
              }
              // also save to library
              createElement({ kind: "palette", name, code: paletteCardCode(name, colors), data: { colors }, tags: ["generated"] }).catch(() => {});
            });
          }}
        />
      )}
    </div>
  );
}
