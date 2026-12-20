import { api } from "./ui";
import { runnable } from "./project";
import { context } from "./Workbench";
import { promptForDialogue } from "./libraryApi";
import { AudioLines, MessagesSquare } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { json } from "@codemirror/lang-json";
import {
  Copy,
  Plus,
  Search,
  Sparkles,
  Save,
  Trash2,
  CopyPlus,
  History,
  RotateCcw,
  Play,
  Pause,
  ChevronRight,
  X,
  Code2,
  MessageSquareText,
  Check,
  AlertCircle,
  Layers3,
} from "lucide-react";
import type {
  ElementKind,
  ElementVersion,
  LibraryElement,
  Project,
  Scene,
} from "./model";
import {
  CODE_KIND,
  KINDS,
  KIND_LABEL,
  createElement,
  deleteElement,
  elementVersions,
  getElement,
  listElements,
  promptForElement,
  referenceFor,
  restoreVersion,
  saveVersion,
  updateElement,
} from "./libraryApi";
import { elementPreview, soundPreview } from "./program";
import { Drawing, type Ops } from "./Draw";
import { Generator } from "./AI";
import "./library.css";

type Props = {
  kind: ElementKind;
  project: Project;
  scene: Scene;
  insert: (e: LibraryElement) => void;
  openSettings: () => void;
  notify: (text: string) => void;
  initialId?: string;
  video?: boolean;
  background?: boolean;
};
const title = (kind: ElementKind) => KIND_LABEL[kind] || kind;
const date = (s: string) => {
  try {
    return new Date(s).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return s;
  }
};
const copy = async (text: string) => {
  await navigator.clipboard.writeText(text);
};

export function Library({
  kind,
  project,
  scene,
  insert,
  openSettings,
  notify,
  initialId,
  video = false,
  background = false,
}: Props) {
  const [assist, showAssist] = useState(false),
    [image, showImage] = useState(false),
    [source, setSource] = useState("Studio"),
    [generationPrompt, remember] = useState("");
  const [instructions, setInstructions] = useState("");
  const [fresh, newDraft] = useState(false),
    [custom, setCustom] = useState(false),
    request = useRef(0),
    promptReq = useRef(0);
  const [items, setItems] = useState<LibraryElement[]>([]),
    [selected, setSelected] = useState<LibraryElement | null>(null),
    [versions, setVersions] = useState<ElementVersion[]>([]),
    [query, setQuery] = useState("");
  const [code, setCode] = useState(""),
    [dataText, setDataText] = useState("{}"),
    [prompt, setPrompt] = useState(""),
    [name, setName] = useState(""),
    [tagsText, setTagsText] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [time, setTime] = useState(0),
    [playing, setPlaying] = useState(false),
    [aiResult, setAiResult] = useState("");
  const refresh = useCallback(async () => {
    try {
      setItems(await listElements(kind));
      setError("");
    } catch (e) {
      setError(String(e));
    }
  }, [kind]);
  useEffect(() => {
    void refresh();
    setSelected(null);
    setVersions([]);
    setAiResult("");
  }, [refresh]);
  const shown = useMemo(
    () =>
      items
        .filter((x) => !background || x.tags.includes("background"))
        .filter(
          (x) =>
            !query ||
            `${x.name} ${x.description} ${x.tags.join(" ")}`
              .toLowerCase()
              .includes(query.toLowerCase()),
        ),
    [items, query, background],
  );
  const select = async (e: LibraryElement) => {
    const n = ++request.current;
    newDraft(false);
    setCustom(false);
    showImage(false);
    remember("");
    setSource("Studio");
    setError("");
    setInstructions("");
    setStagedCode("");
    setCompareVersion(null);
    setSelected(e);
    setName(e.name);
    setCode(e.code || "");
    setPrompt(e.prompt || "");
    setTagsText((e.tags || []).join(", "));
    setDataText(JSON.stringify(e.data || {}, null, 2));
    setTime(2.6);
    setAiResult("");
    try {
      const d = await getElement(e.id);
      if (n === request.current) setVersions(d.versions || []);
    } catch {
      setVersions([]);
    }
  };
  useEffect(() => {
    if (fresh || selected) return;
    const visible = items.filter(
      (x) => !background || x.tags.includes("background"),
    );
    const e = visible.find((x) => x.id === initialId) || visible[0];
    if (e) void select(e);
  }, [initialId, items, selected, fresh]);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(
      () => setTime((t) => (t >= 5.9 ? 0 : t + 0.08)),
      80,
    );
    return () => clearInterval(id);
  }, [playing]);
  function editProgram(value: string) {
    setCode(value);
    if (kind !== "palette") return;
    // Read a literal color list without executing the user's program in the UI.
    const match = value.match(/^colors\s*=\s*\[([^\]\n]+)\]/m);
    if (!match) return;
    const colors = match[1]
      .split(",")
      .map((x) => x.trim().replace(/^['"]|['"]$/g, ""))
      .filter(Boolean);
    if (!colors.length || !colors.every((x) => /^#[0-9a-f]{6}$/i.test(x)))
      return;
    setDataText((previous) => {
      try {
        return JSON.stringify(
          { ...JSON.parse(previous || "{}"), colors, count: colors.length },
          null,
          2,
        );
      } catch {
        return previous;
      }
    });
  }
  const save = async (asNew = false) => {
    if (!name.trim()) return;
    setBusy(true);
    setError("");
    try {
      let data: Record<string, any> = {};
      try {
        data = JSON.parse(dataText || "{}");
      } catch {
        throw new Error("Element data must be valid JSON");
      }
      const tags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      if (background && !tags.includes("background")) tags.push("background");
      if (kind === "dialogue" && !Array.isArray(data.lines))
        throw Error("Add dialogue lines before saving.");
      if (code.trim() && kind === "sound")
        await soundPreview(
          code,
          Math.min(180, data.duration || scene.duration),
        );
      else if (code.trim() && kind !== "dialogue" && kind !== "snippet")
        await elementPreview(code, CODE_KIND[kind] || kind, 6, [0, 1, 4]);
      if (asNew || !selected || selected.origin === "builtin") {
        const e = await createElement({
          kind,
          name: name.trim(),
          code:
            kind === "dialogue" ? JSON.stringify(data.lines, null, 2) : code,
          prompt: generationPrompt || prompt,
          tags,
          data,
          description: instructions || selected?.description || "",
          source,
        });
        await select(e);
        await refresh();
        notify("Saved as a new library element");
      } else {
        const e = await updateElement(selected.id, {
          name: name.trim(),
          code:
            kind === "dialogue" ? JSON.stringify(data.lines, null, 2) : code,
          prompt: generationPrompt || prompt,
          tags,
          data,
          source,
        });
        setSelected(e);
        await refresh();
        notify("Saved as new version");
      }
      if (selected && selected.origin !== "builtin" && !asNew)
        setVersions(await elementVersions(selected.id));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  const create = async () => {
    const n = ++request.current;
    newDraft(true);
    setCustom(false);
    showImage(false);
    remember("");
    setSource("Studio");
    setStagedCode("");
    setAiResult("");
    setError("");
    setInstructions("");
    setCompareVersion(null);
    setSelected(null);
    setName(`New ${label}`);
    setCode(
      background
        ? "def draw(canvas, t, progress, scene, api):\n    api.clear('#1b2238')\n    api.circle(1010, 150, 90, '#ffb15e')\n    api.rect(0, 470, 1280, 250, '#172334')\n    api.rect(0, 520, 1280, 200, '#111923')\n"
        : "",
    );
    setPrompt("");
    setTagsText(background ? "background" : "");
    setDataText("{}");
    setVersions([]);
    try {
      const ref = await referenceFor(kind);
      if (n === request.current && !background)
        editProgram(kind === "dialogue" ? "" : ref.code);
    } catch {
      /* a usable background starter remains ready */
    }
  };
  const buildPrompt = async () => {
    const n = ++promptReq.current;
    try {
      const data = JSON.parse(dataText || "{}");
      const task = [
        background
          ? "Create a full-canvas animated background using draw."
          : "",
        name,
        tagsText,
        instructions,
      ]
        .filter(Boolean)
        .join("\n");
      const result =
        kind === "dialogue"
          ? await promptForDialogue(
              project,
              scene.id,
              task + "\nCurrent lines: " + JSON.stringify(data.lines || []),
            )
          : await promptForElement({
              kind,
              action: selected ? "revise" : "create",
              instructions: task,
              data,
              code,
              context: {
                project: project.name,
                format: project.width + " × " + project.height,
                duration: scene.duration,
                ...context(project, scene),
              },
            });
      if (promptReq.current === n) setPrompt(result.prompt);
    } catch (e) {
      if (promptReq.current === n) setError(String(e));
    }
  };
  useEffect(() => {
    if (custom || !name) return;
    const timer = setTimeout(buildPrompt, 330);
    return () => {
      promptReq.current++;
      clearTimeout(timer);
    };
  }, [
    custom,
    name,
    tagsText,
    code,
    dataText,
    project,
    scene,
    instructions,
    selected,
  ]);
  const previewState = usePreview(code, kind, time);
  const duplicate = async () => {
    if (!selected) return;
    try {
      const e = await createElement({
        kind: selected.kind,
        name: `${selected.name} copy`,
        code: selected.code,
        prompt: selected.prompt,
        data: selected.data,
        tags: selected.tags,
        description: selected.description,
        origin: "user",
        source: `duplicate:${selected.id}`,
      });
      await refresh();
      await select(e);
      notify("Element duplicated");
    } catch (e) {
      setError(String(e));
    }
  };
  const remove = async () => {
    if (
      !selected ||
      selected.origin === "builtin" ||
      !window.confirm(`Delete “${selected.name}” from the library?`)
    )
      return;
    try {
      await deleteElement(selected.id);
      await refresh();
      setSelected(null);
      newDraft(false);
      notify("Element deleted");
    } catch (e) {
      setError(String(e));
    }
  };
  const applyAi = () => {
    if (!aiResult.trim()) return;
    const clean = aiResult
      .trim()
      .replace(/^```(?:python|json)?\s*/i, "")
      .replace(/\s*```$/, "");
    if (kind === "dialogue") {
      try {
        const parsed = JSON.parse(clean);
        const lines = Array.isArray(parsed) ? parsed : parsed?.lines;
        if (
          !Array.isArray(lines) ||
          !lines.length ||
          lines.some(
            (l) =>
              !l ||
              typeof l.text !== "string" ||
              !l.text.trim() ||
              !Number.isFinite(l.start) ||
              l.start < 0 ||
              l.start > scene.duration,
          )
        )
          throw Error("Invalid dialogue");
        setDataText(JSON.stringify({ lines }, null, 2));
        showAssist(false);
        setAiResult("");
        notify("Dialogue JSON staged; inspect and save when ready");
      } catch {
        setError(
          "Expected a JSON array of spoken lines with text and a numeric start within the scene.",
        );
      }
      return;
    }
    setStagedCode(clean);
    setAiResult("");
  };
  const [stagedCode, setStagedCode] = useState("");
  const [compareVersion, setCompareVersion] = useState<ElementVersion | null>(
    null,
  );
  const data = useMemo(() => {
    try {
      return JSON.parse(dataText);
    } catch {
      return {};
    }
  }, [dataText]);
  const lines = Array.isArray(data?.lines) ? data.lines : [];
  const spoken =
    lines.filter((l: any) => l && Number(l.start || 0) <= time).at(-1) ||
    lines[0];
  const label = background ? "background" : title(kind).toLowerCase();
  return (
    <main className={`lib-workspace ${video ? "is-video" : ""}`}>
      <header className="lib-head">
        <div>
          <div className="lib-eyebrow">
            <Layers3 size={14} /> ELEMENT WORKSPACE{" "}
            {background && (
              <span className="lib-chip">BACKGROUND SNIPPETS</span>
            )}
          </div>
          <h1>
            {background ? "Backgrounds" : KINDS.find(([k]) => k === kind)?.[1]}
          </h1>
        </div>
        <div className="lib-head-actions">
          {!video && (
            <button
              onClick={async () => {
                try {
                  await copy((await referenceFor(kind)).code);
                  notify("Reference code copied");
                } catch (e) {
                  setError(String(e));
                }
              }}
            >
              <Copy size={15} /> Copy reference code
            </button>
          )}
          {!video && (
            <button
              className="lib-primary"
              onClick={() => {
                showAssist(false);
                void create();
              }}
            >
              <Plus size={16} /> New {label}
            </button>
          )}
        </div>
      </header>
      <section className="lib-browser">
        <div className="lib-browser-top">
          <div className="lib-count">
            {shown.length} <span>items</span>
          </div>
          <label className="lib-search">
            <Search size={15} />
            <input
              placeholder={`Search ${label}…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
        <div className="lib-gallery">
          {shown.map((e) => (
            <button
              key={e.id}
              aria-label={`Select ${e.name}`}
              className={`lib-card ${selected?.id === e.id ? "selected" : ""}`}
              onClick={() => void select(e)}
            >
              <div className="lib-card-art">
                {e.kind === "palette" && e.data?.colors?.length ? (
                  <div className="lib-swatches">
                    {e.data.colors.slice(0, 6).map((c: string, i: number) => (
                      <i key={i} style={{ background: c }} />
                    ))}
                  </div>
                ) : (
                  <Thumbnail e={e} />
                )}
              </div>
              <div className="lib-card-text">
                <strong>{e.name}</strong>
                <small>
                  {e.tags?.slice(0, 3).join(" · ") ||
                    e.description ||
                    title(e.kind)}
                </small>
                <div>
                  <span>v{e.version || 1}</span>
                  <span>
                    {e.origin === "builtin" ? "Reference" : "Library"}
                  </span>
                </div>
              </div>
            </button>
          ))}
          {!shown.length && (
            <div className="lib-empty">
              No {label} found. Create one to get started.
            </div>
          )}
        </div>
      </section>
      <section className="lib-editor">
        <div className="lib-editor-title">
          <div>
            <span className="lib-eyebrow">
              {selected ? "ELEMENT DETAILS" : "NEW DRAFT"}
            </span>
            <h2>{selected?.name || name || `Create ${label}`}</h2>
          </div>
          {selected && (
            <div className="lib-editor-actions">
              <button title="Duplicate" onClick={() => void duplicate()}>
                <CopyPlus size={15} />
              </button>
              <button
                title="Delete"
                disabled={selected.origin === "builtin"}
                onClick={() => void remove()}
              >
                <Trash2 size={15} />
              </button>
              <button
                onClick={() => {
                  try {
                    const d = JSON.parse(dataText);
                    insert({
                      ...selected,
                      name,
                      code: image ? "" : code,
                      prompt,
                      data: d,
                    });
                  } catch (e) {
                    setError(String(e));
                  }
                }}
              >
                <ChevronRight size={15} /> Insert in studio
              </button>
            </div>
          )}
        </div>
        <div className="lib-columns">
          <div className="lib-preview-col">
            <div className="lib-preview">
              <div className="lib-preview-top">
                <span>LIVE PREVIEW</span>
                {kind !== "sound" && <span>{time.toFixed(1)}s / 6.0s</span>}
              </div>
              <div className="lib-preview-canvas">
                {kind === "dialogue" ? (
                  <div className="lib-spoken">
                    <b>{spoken?.speaker || "Dialogue"}</b>
                    <p>{spoken?.text || "Add a line to start"}</p>
                    <small>{spoken?.direction}</small>
                  </div>
                ) : kind === "sound" ? (
                  <div className="lib-spoken">
                    <AudioLines />
                    <p>{previewState.error || name}</p>
                  </div>
                ) : data?.src && (image || !code) ? (
                  <img src={data.src} alt={name} />
                ) : previewState.ops ? (
                  <Drawing commands={previewState.ops} />
                ) : (
                  <div className="lib-preview-placeholder">
                    <Code2 size={28} />
                    <span>{previewState.error || "Preview appears here"}</span>
                  </div>
                )}
              </div>
              {kind !== "sound" && (
                <div className="lib-transport">
                  <button onClick={() => setPlaying((v) => !v)}>
                    {playing ? (
                      <Pause size={15} />
                    ) : (
                      <Play size={15} fill="currentColor" />
                    )}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="6"
                    step=".05"
                    value={time}
                    onChange={(e) => {
                      setPlaying(false);
                      setTime(+e.target.value);
                    }}
                  />
                  <span>{time.toFixed(1)}s</span>
                </div>
              )}
              {kind === "sound" &&
                (previewState.audioUrl || (!code && data.src)) && (
                  <audio
                    className="lib-audio"
                    controls
                    src={previewState.audioUrl || data.src}
                  />
                )}
            </div>
            {!video && (
              <div className="lib-version-box">
                <div className="lib-section-heading">
                  <span>
                    <History size={15} /> VERSION HISTORY
                  </span>
                  <span>{versions.length} snapshots</span>
                </div>
                {[...versions].reverse().map((v) => (
                  <div className="lib-version" key={v.id}>
                    <span>
                      <b>v{v.version}</b> {v.name}{" "}
                      <small>{date(v.created)}</small>
                      <button
                        className="lib-compare-link"
                        onClick={() => setCompareVersion(v)}
                      >
                        Compare
                      </button>
                    </span>
                    <button
                      onClick={async () => {
                        if (!selected) return;
                        try {
                          await restoreVersion(selected.id, v.id);
                          await select((await getElement(selected.id)).element);
                          await refresh();
                          notify("Version restored");
                        } catch (e) {
                          setError(String(e));
                        }
                      }}
                    >
                      <RotateCcw size={13} /> Restore
                    </button>
                  </div>
                ))}
                {compareVersion && (
                  <pre className="lib-diff">
                    {diffLines(compareVersion.code, code).map((line, i) => (
                      <span
                        key={i}
                        className={
                          line.startsWith("+")
                            ? "added"
                            : line.startsWith("-")
                              ? "removed"
                              : ""
                        }
                      >
                        {line}
                      </span>
                    ))}
                  </pre>
                )}
                {selected && (
                  <button
                    className="lib-full-button"
                    onClick={async () => {
                      try {
                        await saveVersion(selected.id, `${name} snapshot`);
                        setVersions(await elementVersions(selected.id));
                        notify("Version saved");
                      } catch (e) {
                        setError(String(e));
                      }
                    }}
                  >
                    <Save size={14} /> Create snapshot
                  </button>
                )}
              </div>
            )}
          </div>
          <div
            className={
              "lib-detail-col" + (assist || video ? " assist-panel" : "")
            }
          >
            {!video && (
              <div className="lib-switch">
                <button
                  className={!assist ? "active" : ""}
                  onClick={() => showAssist(false)}
                >
                  <Code2 />
                  {kind === "dialogue" ? "Script" : "Motion code"}
                </button>
                <button
                  className={assist ? "active" : ""}
                  onClick={() => showAssist(true)}
                >
                  <Sparkles />
                  Prompt & AI
                </button>
              </div>
            )}
            <div className="lib-fields">
              <label>
                Name
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Element name"
                />
              </label>
              <label>
                Tags
                <input
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="comma, separated, tags"
                />
              </label>
            </div>
            {kind === "character" && !video && (
              <div className="art-choice row wrap">
                <button
                  className={!image ? "active" : ""}
                  onClick={() => showImage(false)}
                >
                  <Code2 />
                  Code art
                </button>
                {data?.src && (
                  <button
                    className={image ? "active" : ""}
                    onClick={() => showImage(true)}
                  >
                    Image art
                  </button>
                )}
                <label>
                  Upload art
                  <input
                    hidden
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const form = new FormData();
                      form.append("file", file);
                      try {
                        const a = await api<{ src: string }>("assets", form);
                        setDataText(
                          JSON.stringify({ ...data, src: a.src }, null, 2),
                        );
                        showImage(true);
                      } catch (e) {
                        setError(String(e));
                      }
                    }}
                  />
                </label>
              </div>
            )}
            <label className="lib-instructions">
              Build instructions
              <textarea
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Describe changes or generation goals…"
                rows={2}
              />
            </label>
            <div className="lib-meta">
              <span>
                {selected
                  ? `v${selected.version} · Updated ${date(selected.updated)}`
                  : "Unsaved draft"}
              </span>
              <span>{selected?.source || "MotionStudio"}</span>
            </div>
            {!video && kind !== "dialogue" && (
              <div className="lib-code">
                <div className="lib-section-heading">
                  <span>
                    <Code2 size={15} /> MOTION CODE
                  </span>
                  <span>Python</span>
                </div>
                <CodeMirror
                  value={code}
                  height="290px"
                  extensions={[python()]}
                  onChange={editProgram}
                  theme="dark"
                  basicSetup={{
                    lineNumbers: true,
                    foldGutter: true,
                    autocompletion: true,
                  }}
                />
                <details className="lib-json">
                  <summary>Structured element data · JSON</summary>
                  <CodeMirror
                    value={dataText}
                    height="120px"
                    extensions={[json()]}
                    onChange={setDataText}
                    theme="dark"
                  />
                </details>
              </div>
            )}
            {kind === "palette" && (
              <PaletteBuilder
                dataText={dataText}
                project={project}
                setDataText={(x) => {
                  setDataText(x);
                  const palette = JSON.parse(x).colors;
                  if (palette?.length)
                    setCode(
                      "colors = " +
                        JSON.stringify(palette) +
                        '\n\ndef draw(canvas, t, progress, scene, api):\n    for i, color in enumerate(colors):\n        width = 1280 / len(colors)\n        api.rect(i * width, 0, width + 1, 720, color)\n        api.text(color, (i + .5) * width, 630, 26, "#ffffff", True, "center")',
                    );
                }}
                notify={notify}
              />
            )}
            {kind === "dialogue" && (
              <DialogueBuilder dataText={dataText} setDataText={setDataText} />
            )}
            {selected?.prompt && (
              <details>
                <summary>Stored prompt · {selected.source}</summary>
                <pre className="lib-diff">{selected.prompt}</pre>
              </details>
            )}
            <div className="lib-prompt">
              <div className="lib-section-heading">
                <span>
                  <MessageSquareText size={15} />{" "}
                  {custom ? "EDITED PROMPT" : "GENERATION PROMPT"}
                </span>
                <div>
                  <button
                    onClick={() => {
                      setCustom(false);
                      void buildPrompt();
                    }}
                  >
                    <Sparkles size={13} /> Refresh
                  </button>
                  <button
                    onClick={() =>
                      void copy(prompt).then(() => notify("Prompt copied"))
                    }
                  >
                    <Copy size={13} /> Copy prompt
                  </button>
                </div>
              </div>
              <textarea
                value={prompt}
                onChange={(e) => {
                  setCustom(true);
                  setPrompt(e.target.value);
                }}
                rows={video ? 9 : 5}
                placeholder="Prompt stored with this element…"
              />
            </div>
            {!video && (
              <div className="lib-ai">
                <div className="lib-section-heading">
                  <span>
                    <Sparkles size={15} /> AI REVIEW & BUILD
                  </span>
                  <button onClick={openSettings}>Settings</button>
                </div>
                <Generator
                  stage={kind === "snippet" ? "scene" : kind}
                  prompt={prompt}
                  onResult={(text, backend) => {
                    setSource(backend);
                    remember(prompt);
                    setAiResult(text);
                  }}
                  openSettings={openSettings}
                  disabled={busy}
                />
                {aiResult && (
                  <div className="lib-ai-result">
                    <span>
                      <AlertCircle size={14} /> Result staged for review
                    </span>
                    <button onClick={applyAi}>
                      <Check size={14} /> Validate / stage
                    </button>
                    <button
                      onClick={() => {
                        setAiResult("");
                        remember("");
                        setSource("Studio");
                      }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
                {stagedCode && (
                  <AiReview
                    original={code}
                    staged={stagedCode}
                    kind={kind}
                    time={time}
                    onDiscard={() => {
                      setStagedCode("");
                      setAiResult("");
                      remember("");
                      setSource("Studio");
                    }}
                    onApply={() => {
                      editProgram(stagedCode);
                      setStagedCode("");
                      setAiResult("");
                      showAssist(false);
                      notify("Reviewed code applied to draft");
                    }}
                  />
                )}
              </div>
            )}
            {error && <div className="lib-error">{error}</div>}
            <div className="lib-save-row">
              <span>Changes are saved as a new version.</span>
              <button
                className="lib-primary"
                disabled={busy || !name.trim() || !!stagedCode || !!aiResult}
                onClick={() => void save()}
              >
                <Save size={15} />{" "}
                {busy
                  ? "Saving…"
                  : selected?.origin === "builtin"
                    ? "Save as my copy"
                    : selected
                      ? "Save as new version"
                      : "Save element"}
              </button>
              {selected?.origin === "user" && (
                <button
                  disabled={busy || !name.trim() || !!stagedCode || !!aiResult}
                  onClick={() => void save(true)}
                >
                  Save as copy
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function opsFor(base: any): Ops | null {
  if (Array.isArray(base)) return base;
  if (!base || typeof base !== "object") return null;
  const x = 640 + (base.x || 0) * 12.8,
    y = 360 + (base.y || 0) * 7.2;
  const color =
    "#ff8754" +
    Math.round(Math.max(0, Math.min(1, base.opacity ?? 1)) * 255)
      .toString(16)
      .padStart(2, "0");
  return [
    ["save"],
    ["translate", x, y],
    ["rotate", base.rotation || 0, 0, 0],
    ["scale", base.scale ?? 1, base.scale ?? 1],
    ["box", -120, -120, 240, 240, color, 45],
    ["circle", 50, -50, 29, "#13141b" + color.slice(-2)],
    ["restore"],
  ];
}
function usePreview(code: string, kind: ElementKind, time: number) {
  const [rows, setRows] = useState<Record<string, any>[]>([]),
    [error, setError] = useState(""),
    [audioUrl, setAudioUrl] = useState("");
  useEffect(() => {
    let active = true,
      url = "";
    setRows([]);
    setError("");
    setAudioUrl("");
    if (!code.trim() || kind === "dialogue") return;
    const timer = setTimeout(async () => {
      try {
        if (kind === "sound") {
          const blob = await soundPreview(code);
          if (active) {
            url = URL.createObjectURL(blob);
            setAudioUrl(url);
          }
        } else {
          const r = await elementPreview(
            runnable(code),
            CODE_KIND[kind] || kind,
            6,
            Array.from({ length: 80 }, (_, i) => i * 0.075),
          );
          if (active) setRows(r.rows);
        }
      } catch (e) {
        if (active) setError(String((e as Error).message || e));
      }
    }, 260);
    return () => {
      active = false;
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [code, kind]);
  return {
    ops: opsFor(
      rows[Math.min(rows.length - 1, Math.round(time / 0.075))]?.base,
    ),
    error,
    audioUrl,
  };
}

function Thumbnail({ e }: { e: LibraryElement }) {
  const ref = useRef<HTMLDivElement>(null),
    [visible, setVisible] = useState(false),
    [ops, setOps] = useState<Ops | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((x) => x.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "140px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!visible || !e.code || e.kind === "sound" || e.kind === "dialogue")
      return;
    let active = true;
    elementPreview(runnable(e.code), CODE_KIND[e.kind] || e.kind, 6, [2.6])
      .then((r) => {
        const row = r.rows?.[0] || {};
        if (active) setOps(opsFor(row.base));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [visible, e.code, e.kind]);
  return (
    <div className={"lib-thumb " + e.kind} ref={ref}>
      {ops ? (
        <Drawing commands={ops} />
      ) : (
        <div className="lib-card-mark">
          {e.kind === "sound" ? (
            <AudioLines />
          ) : e.kind === "dialogue" ? (
            <MessagesSquare />
          ) : e.data.src ? (
            <img src={e.data.src} />
          ) : (
            <Code2 size={23} />
          )}
        </div>
      )}
    </div>
  );
}
function diffLines(a: string, b: string) {
  const x = a.split("\n"),
    y = b.split("\n"),
    out: string[] = [];
  let i = 0;
  while (i < Math.max(x.length, y.length)) {
    if (x[i] !== y[i]) {
      if (x[i] !== undefined) out.push("- " + x[i]);
      if (y[i] !== undefined) out.push("+ " + y[i]);
    } else if (x[i] !== undefined) out.push("  " + x[i]);
    i++;
  }
  return out;
}
function AiReview({
  original,
  staged,
  kind,
  time,
  onDiscard,
  onApply,
}: {
  original: string;
  staged: string;
  kind: ElementKind;
  time: number;
  onDiscard: () => void;
  onApply: () => void;
}) {
  const [valid, setValid] = useState(false),
    [msg, setMsg] = useState("Review generated result before applying.");
  const preview = usePreview(staged, kind, time);
  return (
    <div className="lib-review">
      <b>Generated result review</b>
      <p>{msg}</p>
      <div className="lib-review-grid">
        <pre>
          {diffLines(original, staged).map((x, i) => (
            <span
              key={i}
              className={
                x.startsWith("+") ? "added" : x.startsWith("-") ? "removed" : ""
              }
            >
              {x}
            </span>
          ))}
        </pre>
        <div>
          {preview.audioUrl ? (
            <audio controls src={preview.audioUrl} />
          ) : preview.ops ? (
            <Drawing commands={preview.ops} />
          ) : (
            <small>{preview.error || "Previewing…"}</small>
          )}
        </div>
      </div>
      <div className="lib-review-actions">
        <button
          onClick={() => {
            if (!preview.ops && !preview.audioUrl)
              return setMsg(preview.error || "Wait for a successful preview.");
            if (!staged.trim()) return setMsg("Empty code cannot be applied.");
            if (kind === "dialogue") {
              try {
                JSON.parse(staged);
              } catch {
                return setMsg("Dialogue output is not valid JSON.");
              }
            }
            setValid(true);
            setMsg("Validation passed. Preview and diff are ready.");
          }}
        >
          Validate
        </button>
        <button disabled={!valid} onClick={onApply}>
          Apply as draft
        </button>
        <button onClick={onDiscard}>Discard</button>
      </div>
    </div>
  );
}
function PaletteBuilder({
  dataText,
  setDataText,
  notify,
  project,
}: {
  project: Project;
  dataText: string;
  setDataText: (x: string) => void;
  notify: (x: string) => void;
}) {
  const [mode, setMode] = useState("mood"),
    [mood, setMood] = useState("cinematic dusk"),
    [colors, setColors] = useState<string[]>([]);
  useEffect(() => {
    try {
      const value = JSON.parse(dataText).colors;
      setColors(Array.isArray(value) ? value : []);
    } catch {
      setColors([]);
    }
  }, [dataText]);
  const generate = async () => {
    try {
      if (mode === "image") {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/*";
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file) return;
          const fd = new FormData();
          fd.append("file", file);
          const r = await fetch("/api/palettes/from-image", {
            method: "POST",
            body: fd,
          });
          const d = await r.json();
          if (!r.ok) {
            notify(String(d.detail));
            return;
          }
          setColors(d.colors || []);
          setDataText(
            JSON.stringify(
              {
                colors: d.colors || [],
                description: d.description || "Image palette",
                source: "image",
              },
              null,
              2,
            ),
          );
        };
        input.click();
        return;
      }
      const style =
        project.styles.find((a) => a.id === mood) || project.styles[0];
      if (mode === "style" && !style)
        throw Error("Insert an art style in Studio first.");
      const body =
        mode === "style"
          ? { mode: "style", text: "", style }
          : { mode: "mood", text: mood };
      const r = await fetch("/api/palettes/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then((x) => x.json());
      setColors(r.colors || []);
      setDataText(
        JSON.stringify(
          {
            colors: r.colors || [],
            description: r.description || mood,
            source: mode,
          },
          null,
          2,
        ),
      );
      notify("Palette generated");
    } catch (e) {
      notify(String(e));
    }
  };
  return (
    <div className="lib-palette">
      <div className="lib-section-heading">
        <span>PALETTE BUILDER</span>
      </div>
      <div className="lib-palette-tools">
        {["mood", "style", "image"].map((m) => (
          <button
            className={mode === m ? "active" : ""}
            key={m}
            onClick={() => setMode(m)}
          >
            {m}
          </button>
        ))}
        {mode === "style" ? (
          <select
            aria-label="Select project style"
            value={mood}
            onChange={(e) => setMood(e.target.value)}
          >
            {project.styles.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        ) : (
          mode !== "image" && (
            <input
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              aria-label="Palette mood or style"
            />
          )
        )}
        <button onClick={() => void generate()}>Generate</button>
      </div>
      <div className="lib-swatches">
        {colors.map((c, i) => (
          <i key={i} style={{ background: c }} title={c} />
        ))}
      </div>
      <small>Generated colors are editable in structured JSON.</small>
    </div>
  );
}
function DialogueBuilder({
  dataText,
  setDataText,
}: {
  dataText: string;
  setDataText: (x: string) => void;
}) {
  let rows: any[] = [];
  try {
    const d = JSON.parse(dataText);
    rows = Array.isArray(d) ? d : d.lines || [];
  } catch {}
  return (
    <div className="lib-dialogue">
      <div className="lib-section-heading">
        <span>DIALOGUE LINES</span>
        <button
          onClick={() => {
            const next = [
              ...rows,
              {
                speaker: "Narrator",
                text: "",
                direction: "",
                start: rows.length,
                voice: "",
              },
            ];
            setDataText(JSON.stringify({ lines: next }, null, 2));
          }}
        >
          <Plus size={12} /> Add line
        </button>
      </div>
      {rows.map((r, i) => (
        <div className="lib-dialogue-row" key={i}>
          <input
            aria-label="Speaker"
            value={r.speaker || ""}
            placeholder="Speaker"
            onChange={(e) => {
              rows[i] = { ...r, speaker: e.target.value };
              setDataText(JSON.stringify({ lines: rows }, null, 2));
            }}
          />
          <input
            aria-label="Line"
            value={r.text || ""}
            placeholder="Spoken line"
            onChange={(e) => {
              rows[i] = { ...r, text: e.target.value };
              setDataText(JSON.stringify({ lines: rows }, null, 2));
            }}
          />
          <input
            aria-label="Start time"
            type="number"
            min="0"
            step=".1"
            value={r.start || 0}
            onChange={(e) => {
              rows[i] = { ...r, start: Math.max(0, +e.target.value) };
              setDataText(JSON.stringify({ lines: rows }, null, 2));
            }}
          />
          <input
            aria-label="Voice direction"
            placeholder="Voice direction"
            value={r.direction || ""}
            onChange={(e) => {
              rows[i] = { ...r, direction: e.target.value };
              setDataText(JSON.stringify({ lines: rows }, null, 2));
            }}
          />
          <button
            title="Remove line"
            onClick={() =>
              setDataText(
                JSON.stringify(
                  { lines: rows.filter((_, j) => i !== j) },
                  null,
                  2,
                ),
              )
            }
          >
            <Trash2 />
          </button>
        </div>
      ))}
    </div>
  );
}
