import { useEffect, useState, useMemo, useRef } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { json } from "@codemirror/lang-json";
import {
  Copy,
  Download,
  RefreshCw,
  Check,
  Save,
  LibraryBig,
  WandSparkles,
  Play,
  Pause,
  ChevronRight,
  ArrowLeft,
  Sparkles,
  X,
  ListVideo,
} from "lucide-react";
import {
  type Project,
  type Scene,
  type ElementKind,
  type Cue,
  startOf,
} from "./model";
import {
  createElement,
  promptForMaster,
  promptForElement,
  promptForScene,
  referenceFor,
} from "./libraryApi";
import { api, notice } from "./ui";
import { Preview } from "./Preview";
import { score, useSound } from "./program";
import { generate, Generator } from "./AI";
import { Icon, clean, download } from "./components";
import { blankScene } from "./project";

export function context(p: Project, s: Scene) {
  const styles = p.styles.filter(
    (x) => s.style === x.id || s.styles.includes(x.id),
  );
  return {
    scene: s.name,
    art: styles.map((x) => ({
      name: x.name,
      colors: x.colors,
      guidance: x.guidance,
    })),
    direction: s.prompt,
    background: s.background,
    layers: s.layers.map((l) => ({
      name: l.name,
      art: l.src || l.type,
      content: l.text,
      animation: p.presets.find((a) => a.id === l.motion)?.name,
      effect: p.presets.find((a) => a.id === l.effect)?.name,
    })),
    audio: p.audio
      .filter((c) => !c.scene || c.scene === s.id)
      .map((c) => ({ name: c.name, start: c.start, duration: c.duration })),
    dialogue: s.dialogue,
  };
}
export async function scenePrompt(p: Project, s: Scene, instructions: string) {
  return (
    (await promptForScene(p, s.id, instructions)).prompt +
    "\n\n## Selected elements\n" +
    JSON.stringify(context(p, s), null, 2) +
    "\nReturn one complete draw program in Python only."
  );
}
export async function master(p: Project, instructions: string) {
  return (
    (await promptForMaster(p, instructions)).prompt +
    "\n\n## Selected elements by scene\n" +
    JSON.stringify(
      p.scenes.map((s) => context(p, s)),
      null,
      2,
    ) +
    '\nReturn one complete Python draw program. Dispatch using scene["index"] (zero based).'
  );
}
const py = [python()],
  js = [json()];
export function Listen({ cue }: { cue: Cue }) {
  const src = useSound(cue);
  return (
    <audio
      src={src || undefined}
      controls
      style={{ width: "100%", height: 36 }}
    />
  );
}
type Props = {
  p: Project;
  i: number;
  id: string;
  apply: (doc: Project) => void;
  preview: (doc: Project | null) => void;
  openSettings: () => void;
  promptFirst: boolean;
};
export function Workbench({
  p,
  i,
  id,
  apply,
  preview,
  openSettings,
  promptFirst,
}: Props) {
  const s = p.scenes[i],
    layer = s.layers.find((l) => l.id === id),
    audio = p.audio.find((c) => c.id === id);
  const [scope, change] = useState(layer?.id || audio?.id || s.id),
    [tab, view] = useState(promptFirst ? "Prompt" : "Python");
  const target =
    [p, s, ...s.layers, ...p.audio, ...p.presets, ...p.styles].find(
      (a) => a.id === scope,
    ) || s;
  const kind: ElementKind | "video" =
    target === p
      ? "video"
      : "kind" in target
        ? target.kind === "motion"
          ? "animation"
          : target.kind === "effect"
            ? "effect"
            : "sound"
        : "colors" in target
          ? "style"
          : "layers" in target
            ? "scene"
            : "character";
  const [code, write] = useState(target.code || ""),
    [data, structure] = useState(JSON.stringify(target, null, 2)),
    [instructions, describe] = useState(s.prompt),
    [prompt, setPrompt] = useState(""),
    [custom, mark] = useState(false),
    [err, fail] = useState(""),
    [checking, wait] = useState(false),
    [candidate, review] = useState<Project | null>(null),
    [before, compare] = useState(false);
  const [mode, setMode] = useState("Python"),
    [changes, diff] = useState<string[]>([]),
    [skip, exclude] = useState<string[]>([]);
  const [original, source] = useState(""),
    [full, replaceAll] = useState(true);
  const latest = useRef(0);
  const build = async () => {
    const n = ++latest.current;
    try {
      const out =
        kind === "video"
          ? await master({ ...p, code }, instructions)
          : kind === "scene"
            ? await scenePrompt(
                {
                  ...p,
                  scenes: p.scenes.map((a) => (a === s ? { ...s, code } : a)),
                },
                s,
                instructions,
              )
            : (
                await promptForElement({
                  kind,
                  action: code ? "revise" : "create",
                  code,
                  instructions,
                  data: { ...target, code: undefined },
                  context: context(p, s),
                })
              ).prompt;
      if (latest.current === n) {
        source(out);
        if (!custom) setPrompt(out);
      }
    } catch (e) {
      fail(String(e));
    }
  };
  useEffect(() => {
    const timer = setTimeout(build, 350);
    return () => {
      clearTimeout(timer);
      latest.current++;
    };
  }, [instructions, p, scope, code]);
  useEffect(() => {
    view(promptFirst ? "Prompt" : "Python");
  }, [promptFirst]);
  useEffect(() => () => preview(null), []);
  function clear() {
    review(null);
    preview(null);
    fail("");
    compare(false);
  }
  function switchScope(id: string) {
    const item = [
      p,
      s,
      ...p.presets,
      ...p.styles,
      ...s.layers,
      ...p.audio,
    ].find((a) => a.id === id)!;
    clear();
    change(id);
    write(item.code || "");
    structure(JSON.stringify(item, null, 2));
    mark(false);
    exclude([]);
    setMode("Python");
  }
  async function validate(
    format = mode,
    input = format === "JSON" ? data : code,
    ignored = skip,
  ) {
    wait(true);
    clear();
    try {
      const patch =
        format === "JSON" ? JSON.parse(clean(input)) : { code: clean(input) };
      if (!patch || typeof patch !== "object" || Array.isArray(patch))
        throw Error("Paste an object for this selection.");
      delete patch.id;
      delete patch.version;
      const fields = Object.keys(patch).filter(
        (k) => JSON.stringify(patch[k]) !== JSON.stringify((target as any)[k]),
      );
      const doc = structuredClone(p);
      const dest = [
        doc,
        ...doc.scenes,
        ...doc.scenes[i].layers,
        ...doc.audio,
        ...doc.presets,
        ...doc.styles,
      ].find((x) => x.id === scope)!;
      for (const k of fields)
        if (!ignored.includes(k)) Object.assign(dest, { [k]: patch[k] });
      if (
        full &&
        kind === "video" &&
        format === "Python" &&
        patch.code &&
        !ignored.includes("code")
      )
        for (const scene of doc.scenes) scene.code = "";
      await api("validate", doc);
      if (kind === "sound") {
        const cue = doc.audio.find((a) => a.id === scope)!;
        if (cue.code) await score(cue);
      } else
        for (const a of kind === "video" ? doc.scenes : [doc.scenes[i]])
          await api("frames", {
            project: doc,
            scene: a.id,
            times: [0, a.duration * 0.5, a.duration * 0.97],
          });
      diff(fields);
      review(doc);
      preview(doc);
      setMode(format);
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  async function library() {
    try {
      const info =
        kind === "scene"
          ? {
              astraScene: s,
              presets: p.presets.filter((m) =>
                s.layers.some((l) => l.motion === m.id || l.effect === m.id),
              ),
              styles: p.styles.filter((a) =>
                [s.style, ...s.styles].includes(a.id),
              ),
              duration: s.duration,
              background: s.background,
            }
          : kind === "video"
            ? {}
            : { ...target, code: undefined, id: undefined };
      await createElement({
        kind: kind === "video" ? "snippet" : kind,
        name: target.name,
        code,
        prompt,
        data: info,
        source: "Studio",
        description: instructions,
        tags: [kind],
      });
      notice("Saved to library");
    } catch (e) {
      fail(String(e));
    }
  }
  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    notice("Copied to clipboard");
  };
  return (
    <div className="workbench stack">
      <select
        aria-label="Code scope"
        value={scope}
        onChange={(e) => switchScope(e.target.value)}
      >
        {s.layers.map((l) => (
          <option value={l.id} key={l.id}>
            Layer · {l.name}
          </option>
        ))}
        {p.audio.map((c) => (
          <option value={c.id} key={c.id}>
            Sound · {c.name}
          </option>
        ))}
        <option value={s.id}>Scene · {s.name}</option>
        <option value={p.id}>Whole video · {p.name}</option>
        {p.presets.map((m) => (
          <option key={m.id} value={m.id}>
            {m.kind} · {m.name}
          </option>
        ))}
        {p.styles.map((m) => (
          <option key={m.id} value={m.id}>
            Style · {m.name}
          </option>
        ))}
      </select>
      <div className="row segmented">
        {["Python", "JSON", "Prompt"].map((k) => (
          <button
            key={k}
            className={tab === k ? "active" : ""}
            onClick={() => view(k)}
          >
            {k}
          </button>
        ))}
      </div>
      {tab === "Prompt" ? (
        <>
          <label>
            Direction
            <textarea
              rows={3}
              value={instructions}
              onChange={(e) => describe(e.target.value)}
            />
          </label>
          <div className="row">
            <b>Editable prompt</b>
            <span className="grow" />
            {custom && <small>Edited</small>}
            <Icon
              title="Rebuild prompt"
              onClick={() => {
                setPrompt(original);
                mark(false);
              }}
            >
              <RefreshCw />
            </Icon>
            <Icon title="Copy prompt" onClick={() => copy(prompt)}>
              <Copy />
            </Icon>
          </div>
          <textarea
            rows={10}
            value={prompt}
            onChange={(e) => {
              mark(true);
              setPrompt(e.target.value);
            }}
          />
          <Generator
            stage={kind}
            prompt={prompt}
            openSettings={openSettings}
            disabled={checking}
            onResult={(value) => {
              const c = clean(value);
              write(c);
              view("Python");
              setMode("Python");
              exclude([]);
              void validate("Python", c, []);
            }}
          />
        </>
      ) : (
        <>
          <CodeMirror
            value={tab === "JSON" ? data : code}
            height="clamp(190px, 34vh, 620px)"
            theme="dark"
            extensions={tab === "JSON" ? js : py}
            onChange={(v) => {
              clear();
              exclude([]);
              setMode(tab);
              if (tab === "JSON") structure(v);
              else write(v);
            }}
            placeholder="Paste a program or copy reference code below"
          />
          {kind === "video" &&
            tab === "Python" &&
            p.scenes.some((a) => a.code) && (
              <label className="row">
                <input
                  type="checkbox"
                  checked={full}
                  onChange={(e) => {
                    replaceAll(e.target.checked);
                    clear();
                  }}
                />
                Override existing scene programs
              </label>
            )}
          <div className="row wrap">
            <button onClick={() => copy(tab === "JSON" ? data : code)}>
              <Copy />
              Copy
            </button>
            <button
              onClick={async () => {
                try {
                  await copy(
                    (await referenceFor(kind === "video" ? "scene" : kind))
                      .code,
                  );
                } catch (e) {
                  notice(e);
                }
              }}
            >
              Copy reference code
            </button>
          </div>
          <button
            disabled={checking}
            className="primary"
            onClick={() => validate(tab)}
          >
            {checking ? "Checking…" : "Validate & preview"}
          </button>
        </>
      )}
      {err && <div className="error">{err}</div>}
      {candidate && (
        <div className="review stack">
          <b>
            <Check /> Review changes
          </b>
          {changes.map((k) => (
            <details key={k}>
              <summary>
                <input
                  type="checkbox"
                  checked={!skip.includes(k)}
                  onChange={() => {
                    const next = skip.includes(k)
                      ? skip.filter((v) => v !== k)
                      : [...skip, k];
                    exclude(next);
                    void validate(mode, undefined, next);
                  }}
                />
                {k}
              </summary>
              <pre className="removed">
                {JSON.stringify((target as any)[k], null, 2)}
              </pre>
              <pre>
                {mode === "JSON"
                  ? JSON.stringify(JSON.parse(clean(data))[k], null, 2)
                  : code}
              </pre>
            </details>
          ))}
          {!changes.length && <small>Valid · No changes</small>}
          {kind === "sound" && (
            <Listen
              cue={(before ? p : candidate).audio.find((c) => c.id === scope)!}
            />
          )}
          <div className="row">
            <button
              onClick={() => {
                preview(before ? candidate : null);
                compare(!before);
              }}
            >
              {before ? "Show after" : "Show before"}
            </button>
            <button
              className="primary"
              onClick={() => {
                clear();
                apply(candidate);
                notice("Changes applied");
              }}
            >
              Apply
            </button>
            <Icon title="Dismiss review" onClick={clear}>
              <X />
            </Icon>
          </div>
        </div>
      )}
      <button onClick={library}>
        <LibraryBig />
        Save to library
      </button>
    </div>
  );
}

export function Automation({
  p,
  i,
  apply,
  openSettings,
  selectScene,
  browse,
}: {
  p: Project;
  i: number;
  apply: (doc: Project) => void;
  openSettings: () => void;
  selectScene: (i: number) => void;
  browse: () => void;
}) {
  const [brief, setBrief] = useState(
      () => localStorage.getItem("astra:brief:" + p.id) || "",
    ),
    [prompt, setPrompt] = useState(""),
    [custom, modify] = useState(false),
    [result, paste] = useState(""),
    [doc, stage] = useState<Project | null>(null),
    [error, fail] = useState(""),
    [busy, work] = useState(""),
    [time, seek] = useState(1),
    [playing, play] = useState(false),
    [before, compare] = useState(false);
  const [keepLayers, keep] = useState(true),
    [scope, choose] = useState("Whole video"),
    [render, queue] = useState(false),
    [selected, check] = useState<string[]>([]);
  const s = p.scenes[i],
    shown = doc && !before && selected.includes(s.id) ? doc : p,
    a = shown.scenes[i];
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      if (!custom)
        (scope === "Current scene"
          ? scenePrompt(p, s, brief)
          : master(p, brief)
        )
          .then((v) => {
            if (live) setPrompt(v);
          })
          .catch((e) => fail(String(e)));
    }, 220);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [p, s, brief, custom, scope]);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => seek((x) => (x + 0.05) % a.duration), 50);
    return () => clearInterval(t);
  }, [playing, a]);
  async function validate(text: string, batch?: string[]) {
    stage(null);
    work("Validating programs…");
    fail("");
    try {
      const next = structuredClone(p),
        code = clean(text);
      if (batch) next.scenes.forEach((s, j) => (s.code = batch[j]));
      else if (scope === "Current scene") next.scenes[i].code = code;
      else {
        next.code = code;
        next.scenes.forEach((s) => (s.code = ""));
      }
      if (!batch && !code) throw Error("Paste a complete program first.");
      const scenes = scope === "Current scene" ? [next.scenes[i]] : next.scenes;
      for (const a of scenes) {
        if (!keepLayers)
          a.layers = a.layers.map((l) => ({ ...l, hidden: true }));
        if (brief) a.prompt = brief;
      }
      await api("validate", next);
      for (const a of scenes)
        await api("frames", {
          project: next,
          scene: a.id,
          times: [0, a.duration / 2, a.duration * 0.95],
        });
      check(scenes.map((a) => a.id));
      stage(next);
      compare(false);
    } catch (e) {
      fail(String(e));
    } finally {
      work("");
    }
  }
  async function batch() {
    const codes: string[] = [];
    try {
      fail("");
      stage(null);
      for (const a of p.scenes) {
        work(
          "Generating " +
            a.name +
            " · " +
            (codes.length + 1) +
            " / " +
            p.scenes.length,
        );
        const input = await scenePrompt(
          p,
          a,
          brief + "\nMaster direction:\n" + prompt,
        );
        codes.push(clean(await generate("scene", input)));
      }
      await validate("", codes);
    } catch (e) {
      fail(String(e));
      work("");
    }
  }
  return (
    <section className="automation">
      <div className="story stack">
        <h2>Storyboard</h2>
        <button onClick={browse}>
          <ListVideo />
          Select elements
        </button>
        {p.scenes.map((x, j) => (
          <button
            className={"story-row " + (i === j ? "active" : "")}
            key={x.id}
            onClick={() => {
              selectScene(j);
              seek(Math.min(1, x.duration / 2));
              if (scope === "Current scene") {
                stage(null);
                modify(false);
                paste("");
              }
            }}
          >
            <span>{String(j + 1).padStart(2, "0")}</span>
            {x.name}
            <span className="grow" />
            {x.duration}s
          </button>
        ))}
      </div>
      <div className="auto-mid stack">
        <h2>Video automation</h2>
        <Preview p={shown} s={a} time={time} playing={playing} />
        <div className="row">
          <Icon title="Play preview" onClick={() => play(!playing)}>
            {playing ? <Pause /> : <Play />}
          </Icon>
          <input
            className="grow"
            type="range"
            min={0}
            max={a.duration}
            step={0.02}
            value={time}
            onChange={(e) => seek(+e.target.value)}
          />
          {time.toFixed(1)}s
        </div>
        <b>{a.name} · Selected elements</b>
        <div className="row wrap">
          {[
            ...a.layers.map((l) => l.name),
            ...shown.audio
              .filter((c) => !c.scene || c.scene === a.id)
              .map((c) => c.name),
            ...shown.styles
              .filter((x) => x.id === a.style || a.styles.includes(x.id))
              .map((x) => x.name),
          ].map((n, k) => (
            <span className="token" key={k}>
              {n}
            </span>
          ))}
        </div>
        {error && <div className="error">{error}</div>}
        {busy && <b>{busy}</b>}
        {doc && (
          <div className="stack review">
            <h3>Review generated programs</h3>
            <p>
              Selected programs will replace the current backgrounds.{" "}
              {keepLayers
                ? "Existing layers stay visible."
                : "Existing layers will be hidden."}{" "}
              Audio is preserved.
            </p>
            {doc.scenes.map((x, j) =>
              scope === "Current scene" && j !== i ? null : (
                <details key={x.id}>
                  <summary>
                    <input
                      type="checkbox"
                      checked={selected.includes(x.id)}
                      onChange={(e) =>
                        check(
                          e.target.checked
                            ? [...selected, x.id]
                            : selected.filter((id) => id !== x.id),
                        )
                      }
                    />
                    {x.name}
                  </summary>
                  <pre className="removed">{p.scenes[j].code || p.code}</pre>
                  <pre>{x.code || doc.code}</pre>
                </details>
              ),
            )}
            <label className="row">
              <input
                type="checkbox"
                checked={render}
                onChange={(e) => queue(e.target.checked)}
              />
              Queue MP4 after applying
            </label>
            <div className="row">
              <button onClick={() => compare(!before)}>
                {before ? "Show after" : "Show before"}
              </button>
              <button
                className="primary"
                disabled={!selected.length}
                onClick={async () => {
                  const next = {
                    ...doc,
                    code:
                      selected.length === p.scenes.length ? doc.code : p.code,
                    scenes: doc.scenes.map((x, j) =>
                      selected.includes(x.id)
                        ? {
                            ...x,
                            code:
                              x.code ||
                              (selected.length === p.scenes.length
                                ? ""
                                : doc.code),
                          }
                        : p.scenes[j],
                    ),
                  };
                  apply(next);
                  if (render)
                    try {
                      await api("jobs", { project: next, scene: "" });
                      notice("Render queued in Export");
                    } catch (e) {
                      notice(e);
                    }
                }}
              >
                Apply selected
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="auto-side stack">
        <select
          aria-label="Automation scope"
          value={scope}
          onChange={(e) => {
            choose(e.target.value);
            stage(null);
            paste("");
            modify(false);
          }}
        >
          {["Whole video", "Current scene", "Scene by scene"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <label>
          Creative direction
          <textarea
            rows={3}
            value={brief}
            onChange={(e) => {
              setBrief(e.target.value);
              localStorage.setItem("astra:brief:" + p.id, e.target.value);
            }}
            placeholder="Describe the story, style and pacing…"
          />
        </label>
        <label className="row">
          <input
            type="checkbox"
            checked={keepLayers}
            onChange={(e) => {
              keep(e.target.checked);
              stage(null);
            }}
          />
          Keep existing layers over generated visuals
        </label>
        <div className="row">
          <b>{scope === "Current scene" ? "Scene" : "Master video"} prompt</b>
          <span className="grow" />
          {custom && <button onClick={() => modify(false)}>Rebuild</button>}
          <Icon
            title="Download prompt"
            onClick={() => download(p.name + ".md", prompt)}
          >
            <Download />
          </Icon>
          <Icon
            title="Copy prompt"
            onClick={() => {
              navigator.clipboard.writeText(prompt);
              notice("Prompt copied");
            }}
          >
            <Copy />
          </Icon>
        </div>
        <textarea
          rows={12}
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            modify(true);
          }}
        />
        {scope === "Scene by scene" ? (
          <>
            <p>
              Runs one request per scene using your scene default, then
              validates every result for review.
            </p>
            <button onClick={openSettings}>Model settings</button>
            <button
              className="primary"
              disabled={!!busy || !prompt}
              onClick={batch}
            >
              <Sparkles />
              Generate {p.scenes.length} scenes
            </button>
          </>
        ) : (
          <>
            <Generator
              stage={scope === "Current scene" ? "scene" : "video"}
              prompt={prompt}
              openSettings={openSettings}
              disabled={!!busy}
              onResult={(v) => {
                paste(clean(v));
                void validate(v);
              }}
            />
            <label>
              Import a response
              <textarea
                rows={4}
                value={result}
                onChange={(e) => {
                  paste(e.target.value);
                  stage(null);
                }}
                placeholder="Paste the returned program here…"
              />
            </label>
            <button
              disabled={!result || !!busy}
              onClick={() => validate(result)}
            >
              Validate & preview
            </button>
          </>
        )}
      </div>
    </section>
  );
}
