import { useState, useMemo } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { json } from "@codemirror/lang-json";
import {
  Copy,
  FileInput,
  Sparkles,
  CheckCheck,
  ClipboardPaste,
  ArrowRight,
  Eye,
  CodeXml,
  WandSparkles,
} from "lucide-react";
import {
  B,
  Area,
  Check,
  Modal,
  Select,
  api,
  copy,
  notice,
  pick,
  Tip,
} from "./ui";
import { useStudio, type Scope } from "./studio";
import { Preview } from "./Preview";
import type { Project, Scene, Layer } from "./model";

import { format, safe, isObj, diffs, Delta, type Diff, type Obj } from "./Diff";
import { ModelPicker, type BackendChoice } from "./ai/ModelPicker";
import { ai, errText } from "./ai/aiApi";
function apply(base: any, changes: Diff[]) {
  const result = structuredClone(base);
  for (const { keys, after } of changes) {
    if (!keys.every(safe)) throw Error("Invalid field name");
    const key = keys.at(-1)!,
      target = keys.slice(0, -1).reduce((o, k) => o[k], result);
    if (after === undefined) delete target[key];
    else target[key] = after;
  }
  return result;
}
function merge(a: Obj, b: Obj): Obj {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (!safe(k) || !Object.hasOwn(a, k))
      throw Error("Unknown field “" + k + "” in this selection.");
    out[k] = isObj(v) && isObj(a[k]) ? merge(a[k], v) : v;
  }
  return out;
}
export default function Workspace({
  scope,
  code,
}: {
  scope: Scope;
  code: boolean;
}) {
  const { p, s, l, edit, open, confirm, i } = useStudio();
  const [mode, setMode] = useState(code ? "Data" : "Prompt");
  const [key, choose] = useState(scope.group + ":" + (scope.id || ""));
  const [group, id] = key.split(":");
  const options: [string, string][] = [
    ["project:", "Whole video"],
    ...p.scenes.map(
      (a) => ["scenes:" + a.id, "Scene · " + a.name] as [string, string],
    ),
    ...s.layers.map(
      (a) => ["layers:" + a.id, "Layer · " + a.name] as [string, string],
    ),
  ];
  for (const g of [
    "styles",
    "characters",
    "presets",
    "audio",
    "templates",
  ] as const)
    for (const a of p[g]) options.push([g + ":" + a.id, g + " · " + a.name]);
  const path =
    group === "project"
      ? []
      : group === "layers"
        ? [
            "scenes",
            String(i),
            "layers",
            String(s.layers.findIndex((a) => a.id === id)),
          ]
        : [
            group,
            String((p as any)[group]?.findIndex((a: Obj) => a.id === id)),
          ];
  const current = path.reduce((a, k) => a[k], p as Obj);
  const [text, write] = useState<string>(),
    [selected, highlight] = useState(""),
    [changes, setChanges] = useState<Diff[]>([]),
    [excluded, exclude] = useState<number[]>([]);
  const [instructions, setInstructions] = useState(""),
    [error, report] = useState(""),
    [status, setStatus] = useState(""),
    [prompt, setPrompt] = useState(""),
    [busy, wait] = useState(false);
  const [choice, setChoice] = useState<BackendChoice>({ providerId: "", toolId: "", model: "" }),
    [aiBusy, setAiBusy] = useState(false),
    [aiMeta, setAiMeta] = useState("");
  const stage = useMemo(() => {
    if (group === "presets") {
      const preset = p.presets.find((a) => a.id === id);
      return preset?.kind === "effect" ? "effect" : "animation";
    }
    const map: Record<string, string> = {
      project: "video", scenes: "scene", layers: "scene", styles: "style",
      characters: "character", audio: "sound", templates: "scene", assets: "scene",
    };
    return map[group] || "scene";
  }, [group, id, p]);
  async function runAi() {
    const promptText = prompt || (await draft());
    if (!promptText) {
      notice("Generate a prompt first.");
      return;
    }
    setAiBusy(true);
    setAiMeta("");
    try {
      const r = await ai.generate({
        context: {projectId:p.id},
        stage,
        prompt: promptText,
        instructions: instructions || undefined,
        providerId: choice.providerId || undefined,
        toolId: choice.toolId || undefined,
        model: choice.model || undefined,
      });
      setAiMeta(
        (r.provider || r.tool || r.backend) + " · " + r.model + " · " +
        (r.elapsed_ms / 1000).toFixed(1) + "s",
      );
      reset(r.text.trim());
      setMode("Data");
      notice("AI reply loaded. Validate, preview the diff, then apply — nothing is applied silently.");
    } catch (e) {
      report(errText(e));
    } finally {
      setAiBusy(false);
    }
  }
  const [fields, setFields] = useState([
    "Selection",
    "Format",
    "Style",
    "Timing",
  ]);
  const [result, out] = useState("Structured patch");
  const content = text ?? format(current);
  function reset(v?: string) {
    write(v);
    setChanges([]);
    exclude([]);
    report("");
    setStatus("");
    highlight("");
  }
  function guard(action: () => void) {
    if (text !== undefined && text !== format(current))
      confirm("Discard uncommitted data edits?", action);
    else action();
  }
  const context: Obj = {
    Selection: current,
    Format: { width: p.width, height: p.height, fps: p.fps },
    Style: p.styles.find((a) => a.id === s.style),
    Timing: p.scenes.map(({ name, duration }) => ({ name, duration })),
    Scene: s,
    Audio: p.audio,
    "Full project": p,
  };
  const draft = async (): Promise<string> => {
    wait(true);
    report("");
    try {
      const v = await api<{ prompt: string }>("prompt", {
        project: p,
        scope: options.find((a) => a[0] === key)?.[1],
        instructions: [
          instructions || "Improve the composition and timing.",
          result === "Media prompt"
            ? "Write a standalone generation prompt for an external media tool."
            : result === "Motion code"
              ? "Return a complete Python program for this selection following the MotionStudio code contract: entry point, sandbox rules, and one fenced code block only."
              : result === "Structured patch"
              ? "Return a JSON object with only changed fields on the selected item. Keep IDs unchanged. Replace arrays in full. No code fences."
              : "Return a complete valid MotionStudio v1 JSON object for this scope. Preserve required keys and IDs. No code fences.",
          "Preserve all details outside the selection. Use only existing local asset references.",
        ].join(" "),
        context: Object.fromEntries(fields.map((k) => [k, context[k]])),
      });
      setPrompt(v.prompt);
      return v.prompt;
    } catch (e) {
      report(String(e));
      return "";
    } finally {
      wait(false);
    }
  };
  async function validate() {
    wait(true);
    report("");
    setChanges([]);
    exclude([]);
    try {
      const data = JSON.parse(
        content
          .trim()
          .replace(/^\x60{3}(?:json)?\s*/i, "")
          .replace(/\x60{3}$/, ""),
      );
      if (!isObj(data))
        throw Error("Paste one JSON object or a partial field patch.");
      const next = merge(current, data);
      if (next.id !== current.id)
        throw Error("The selected ID must be preserved.");
      const ds = diffs(current, next, path);
      const check = await api<{ warnings: string[] }>("validate", apply(p, ds));
      setChanges(ds);
      setStatus(
        (ds.length
          ? ds.length + (ds.length===1?" change ready to review.":" changes ready to review.")
          : "Valid data. No changes.") +
          " " +
          check.warnings.join(" "),
      );
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  const chosen = changes.filter((_, i) => !excluded.includes(i));
  const preview = useMemo(() => apply(p, chosen) as Project, [p, chosen]);
  const sceneFor = (v: Project) => {
    const base =
      group === "scenes"
        ? v.scenes.find((a) => a.id === id)!
        : v.scenes[i] || v.scenes[0];
    if (group === "templates") return v.templates.find((a) => a.id === id)!;
    if (group === "styles") {
      const a = v.styles.find((a) => a.id === id)!;
      return {
        ...base,
        background: a.background,
        layers: base.layers.map((x) => ({ ...x, font: a.font })),
      };
    }
    if (group === "characters")
      return { ...base, layers: [v.characters.find((a) => a.id === id)!] };
    if (group === "presets") {
      const preset = v.presets.find((a) => a.id === id)!;
      const target = l?.id || base.layers.at(-1)?.id;
      return {
        ...base,
        layers: base.layers.map((layer) =>
          layer.id === target ? { ...layer, [preset.kind]: preset.id } : layer,
        ),
      };
    }
    return base;
  };
  async function commit() {
    try {
      wait(true);
      await api("validate", preview);
      edit(preview);
      open("");
      notice("Applied " + chosen.length + " changes · Ctrl Z to undo");
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Modal
      title={code ? "Project data" : "AI Assist"}
      wide
      close={() => guard(() => open(""))}
    >
      <div className="workspace">
        <div className="row wrap">
          <div className="tabs">
            {["Prompt", "Data"].map((v) => (
              <B
                key={v}
                className={mode === v ? "current" : ""}
                onClick={() => setMode(v)}
              >
                {v === "Prompt" ? <Sparkles /> : <CodeXml />}
                {v}
              </B>
            ))}
          </div>
          <span className="grow" />
          <Select
            label="Editing scope"
            value={key}
            options={options}
            set={(v) =>
              guard(() => {
                choose(v);
                reset();
                setPrompt("");
              })
            }
          />
        </div>
        {mode === "Prompt" ? (
          <div className="two">
            <div className="stack">
              <Select
                label="Ask for"
                value={result}
                options={["Structured patch", "Complete JSON", "Motion code", "Media prompt"]}
                set={(v) => {
                  out(v);
                  setPrompt("");
                }}
              />
              <Area
                label="Instructions"
                value={instructions}
                set={(v) => {
                  setInstructions(v);
                  setPrompt("");
                }}
                rows={4}
                placeholder="Describe the changes you want…"
              />
              <HeaderText />{" "}
              <div className="pair">
                {Object.keys(context).map((k) => (
                  <Check
                    key={k}
                    label={k}
                    value={fields.includes(k)}
                    set={(v) => {
                      setFields(
                        v ? [...fields, k] : fields.filter((t) => t !== k),
                      );
                      setPrompt("");
                    }}
                  />
                ))}
              </div>
              <B className="primary" disabled={busy} onClick={draft}>
                <Sparkles /> Generate prompt
              </B>
              <hr />
              <div className="row wrap" style={{ alignItems: "center" }}>
                <ModelPicker
                  stage={stage}
                  value={choice}
                  onChange={setChoice}
                  onManage={() => open(choice.toolId ? "tools" : "ai")}
                />
                <B
                  className="primary"
                  disabled={aiBusy || busy || (!prompt && busy)}
                  onClick={runAi}
                >
                  <WandSparkles /> {aiBusy ? "Asking…" : "Run with AI"}
                </B>
              </div>
              {aiMeta && <small className="muted">{aiMeta}</small>}
              <small className="muted">
                Runs the stage model and loads the reply into the Data tab for
                validate → preview → diff → apply. Without a provider, copy the
                prompt to any external tool instead.
              </small>
            </div>
            <div className="stack">
              <Area
                rows={13}
                label="Portable prompt"
                value={prompt}
                set={setPrompt}
                placeholder="Generate a prompt, copy it to your AI tool, then review its JSON response in Data. Nothing is sent externally."
              />
              <div className="row wrap">
                <B
                  className="bordered"
                  disabled={!prompt}
                  onClick={() => copy(prompt)}
                >
                  <Copy /> Copy prompt
                </B>
                <B
                  onClick={() => {
                    setMode("Data");
                    if (text === undefined) reset("");
                  }}
                >
                  Paste response <ArrowRight />
                </B>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="row wrap">
              <B className="bordered" onClick={() => copy(format(p))}>
                Copy project
              </B>
              <B onClick={() => copy(content)}>Copy scope</B>
              <B disabled={!selected} onClick={() => copy(selected)}>
                Copy selection
              </B>
              <B
                onClick={() =>
                  navigator.clipboard.readText().then(reset).catch(notice)
                }
              >
                <ClipboardPaste /> Paste
              </B>
              <B
                onClick={() =>
                  pick(".json,.txt", async (f) => reset(await f.text()))
                }
              >
                <FileInput /> Import
              </B>
              <B
                onClick={() => {
                  try {
                    reset(format(JSON.parse(content)));
                  } catch (e) {
                    report(String(e));
                  }
                }}
              >
                Format
              </B>
              <B onClick={() => reset()}>Reset</B>
            </div>
            <CodeMirror
              height="min(34vh,320px)"
              theme={
                document.documentElement.dataset.theme === "dark"
                  ? "dark"
                  : "light"
              }
              value={content}
              extensions={[json()]}
              onChange={(v) => reset(v)}
              onUpdate={(v) => {
                const a = v.state.selection.main;
                highlight(v.state.sliceDoc(a.from, a.to));
              }}
            />
            <div className="row wrap">
              <B className="bordered" disabled={busy} onClick={validate}>
                <CheckCheck /> Validate & preview
              </B>
              <span className="grow">{status}</span>
              <B
                className="primary"
                disabled={busy || !chosen.length}
                onClick={commit}
              >
                Apply {chosen.length || ""} changes
              </B>
            </div>
            {!!changes.length && (
              <div className="two">
                <div className="stack">
                  <p>Before</p>
                  <Preview p={p} s={sceneFor(p)} />
                  <p>After</p>
                  <Preview p={preview} s={sceneFor(preview)} />
                </div>
                <div className="diffList">
                  {changes.map((d, n) => (
                    <label key={n} className="row">
                      <input
                        type="checkbox"
                        checked={!excluded.includes(n)}
                        onChange={(e) =>
                          exclude(
                            e.target.checked
                              ? excluded.filter((a) => a !== n)
                              : [...excluded, n],
                          )
                        }
                      />
                      <Delta d={d} />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
function HeaderText() {
  return (
    <div className="row">
      Include context{" "}
      <Tip>
        The selection includes all its nested fields. Whole video includes every
        scene and track. Review the prompt before sharing.
      </Tip>
    </div>
  );
}
