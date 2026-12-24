import { useEffect, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import {
  Library as LibraryIcon,
  Search,
  Copy,
  Trash2,
  History,
  Save,
  RotateCcw,
  Plus,
  WandSparkles,
  Play,
  Pause,
  CheckCheck,
  Download,
  FileJson2,
} from "lucide-react";
import { useStudio } from "./studio";
import {parse as parseRig,compatible,compile} from "./rig";
import type { Asset } from "./model";
import { B, Input, Area, Check, Modal, Select, api, copy, notice, pick } from "./ui";
import { Drawing } from "./Draw";
import { uid, layer, line, lengthOf, type LibraryElement, type ElementVersion, type ElementKind } from "./model";
import {
  KINDS,
  KIND_LABEL,
  CODE_KIND,
  listElements,
  getElement,
  createElement,
  updateElement,
  deleteElement,
  elementVersions,
  saveVersion,
  restoreVersion,
  referenceFor,
  promptForElement,
  generatePalette,
  paletteFromImage,
} from "./libraryApi";
import { useElementRows } from "./libraryApi";
import { soundPreview } from "./program";
import { stamp } from "./studio";
import { ModelPicker, type BackendChoice } from "./ai/ModelPicker";
import { ai, errText } from "./ai/aiApi";
import { stageForKind } from "./ai/aiApi";

/* ---------------- element preview surfaces ---------------- */

export function ElementPreview({ e, height = 260 }: { e: LibraryElement; height?: number }) {
  const kind = CODE_KIND[e.kind] || e.kind;
  const [t, setT] = useState(1.2);
  const [playing, play] = useState(false);
  const samples=e.code?.startsWith("# MotionStudio rig ")?96:12;
  const times = Array.from({ length: samples }, (_, i) => (i * 6) / samples);
  const { rows, error } = useElementRows(e.code, e.kind, 6, times);
  const raf = useRef(0);
  useEffect(() => {
    if (!playing) return;
    const begin = performance.now();
    const tick = (now: number) => {
      setT(((now - begin) / 1000) % 6);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing]);

  if (e.kind === "palette") {
    const colors: string[] = e.data?.colors || [];
    return (
      <div className="stack">
        <div className="paletteSwatches" style={{ height }}>
          {colors.map((c, i) => (
            <div key={i} style={{ background: c, flex: 1 }} title={c} />
          ))}
        </div>
        <small>{colors.join(" · ")}</small>
      </div>
    );
  }
  if (e.kind === "dialogue") {
    const lines = e.data?.lines || [];
    return (
      <div className="dialogueTable" style={{ maxHeight: height, overflow: "auto" }}>
        {(lines as any[]).map((l, i) => (
          <div className="dialogueRow" key={i}>
            <strong>{l.speaker || "—"} </strong>
            <span>{String(l.text)}</span>
            <small>{l.direction} · {Number(l.start).toFixed(1)}s</small>
          </div>
        ))}
      </div>
    );
  }
  if (e.kind === "sound") {
    return <SoundPreview code={e.code} duration={Number(e.data?.duration) || 12} />;
  }
  if (e.kind === "animation" && rows) {
    const row = rows[Math.max(0, Math.min(rows.length - 1, Math.floor((t / 6) * 12)))]?.base || {};
    return (
      <div className="stack">
        <div className="motionStage" style={{ height }}>
          <div
            className="motionDot"
            style={{
              transform: `translate(${(row.x || 0) * 4}px, ${(row.y || 0) * 4}px) rotate(${row.rotation || 0}deg) scale(${row.scale || 1})`,
              opacity: row.opacity ?? 1,
            }}
          />
        </div>
        <div className="row">
          <B onClick={() => play(!playing)}>{playing ? <Pause /> : <Play />}</B>
          <input
            type="range"
            className="grow"
            min={0}
            max={6}
            step={0.05}
            value={t}
            onChange={(ev) => {
              play(false);
              setT(+ev.target.value);
            }}
          />
          <small>{t.toFixed(1)}s</small>
        </div>
        <small className="muted">x {row.x?.toFixed?.(1)} · y {row.y?.toFixed?.(1)} · rot {row.rotation?.toFixed?.(1)} · scale {row.scale?.toFixed?.(2)}</small>
      </div>
    );
  }
  if(e.data?.boneClip)return <p>Choose a {e.data.boneClip.family} rig in your scene to apply this motion, or preview it in Rig.</p>;
  if (!e.code) {
    return <p className="muted" style={{ height }}>No code preview for this element.</p>;
  }
  if (rows) {
    const ops = rows[Math.max(0, Math.min(rows.length - 1, Math.floor((t / 6) * samples)))]?.base || [];
    return (
      <div className="stack">
        <div className="playerFrame" style={{ aspectRatio: "16/9", maxWidth: "100%" }}>
          <Drawing commands={ops} />
        </div>
        <div className="row">
          <B onClick={() => play(!playing)}>{playing ? <Pause /> : <Play />}</B>
          <input
            type="range"
            className="grow"
            aria-label="Scrub preview"
            min={0}
            max={6}
            step={0.05}
            value={t}
            onChange={(ev) => {
              play(false);
              setT(+ev.target.value);
            }}
          />
          <small>{t.toFixed(1)}s</small>
        </div>
      </div>
    );
  }
  return (
    <p className="muted">{error ? <span className="error">{String(error).slice(0, 200)}</span> : "Running preview…"}</p>
  );
}

function SoundPreview({ code, duration }: { code: string; duration: number }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    soundPreview(code, duration)
      .then((blob: Blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => setUrl(""));
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [code, duration]);
  return <div className="stack">{url ? <audio controls src={url} /> : <p className="muted">Synthesizing score…</p>}</div>;
}

/* ---------------- placing elements into the project ---------------- */

export function placeIntoProject(
  e: LibraryElement,
  ctx: { p: any; s: any; i: number; edit: (patch: any) => void; addScene?: (s?: any, at?: number) => void; select?: (id: string) => void; show?: (v: string) => void; targetLayerId?: string },
) {
  const p = structuredClone(ctx.p);
  const scene = p.scenes[ctx.i];
  const exists = (arr: any[], id: string) => arr.some((x) => x.id === id);
  const put = (arr: any[], item: any) => {
    if (!exists(arr, item.id)) arr.push(item);
    else arr.splice(arr.findIndex((x) => x.id === item.id), 1, item);
  };
  switch (e.kind) {
    case "style": {
      put(p.styles, {
        id: e.id,
        name: e.name,
        description: e.description || "",
        background: e.data?.background || "#F4EDDF",
        colors: e.data?.colors || [],
        font: e.data?.font || "Georgia",
        guidance: e.data?.guidance || "",
        source: "Library: " + e.name,
        code: e.code || "",
      });
      scene.style = e.id;
      scene.background = e.data?.background || scene.background;
      break;
    }
    case "palette": {
      const id = "pal-" + e.id;
      put(p.styles, {
        id,
        name: e.name + " palette",
        description: e.description || "",
        background: (e.data?.colors || [])[3] || "#F4EDDF",
        colors: e.data?.colors || [],
        font: "Georgia",
        guidance: "",
        source: "Palette: " + e.name,
      });
      scene.style = id;
      break;
    }
    case "character": {
      const copy2 = { ...layer("character", "", e.name), src: String(e.data?.src || ""), id: uid(), origin: e.id, code: e.code || "", size: 45 };
      scene.layers.push(copy2);
      ctx.select?.(copy2.id);
      break;
    }
    case "animation":
    case "effect": {
      const kind = e.kind === "animation" ? "motion" : "effect";
      if(e.data?.boneClip){
        const target=scene.layers.find((a:ReturnType<typeof layer>)=>a.id===ctx.targetLayerId)||
          scene.layers.find((a:ReturnType<typeof layer>)=>parseRig(a.code||""));
        const rig=parseRig(target?.code||"")?.[0];
        if(!rig||!compatible(rig,e.data.boneClip))return notice("Choose a compatible "+e.data.boneClip.family+" rig with the required bones.");
        target.code=compile(rig,e.data.boneClip);
        break;
      }
      put(p.presets, {
        id: "lb-" + e.id,
        name: e.name,
        kind,
        action: e.kind === "animation" ? "Keyframes" : (["Shadow", "Glow", "Blur", "Grayscale"].includes(e.data?.action) ? e.data.action : "Shadow"),
        duration: e.data?.duration || 2,
        delay: e.data?.delay || 0,
        easing: (e.data?.easing as any) || "ease-out",
        intensity: e.data?.intensity ?? 1,
        loop: !!e.data?.loop,
        frames: e.data?.frames || [],
        code: e.code || "",
      });
      const aim = (ctx.targetLayerId && scene.layers.find((l: any) => l.id === ctx.targetLayerId)) || scene.layers[0];
      if (aim) aim[kind] = "lb-" + e.id;
      break;
    }
    case "scene": {
      const newScene = {
        ...scene,
        id: uid(),
        name: e.name,
        duration: e.data?.duration || 5,
        background: e.data?.background || scene.background,
        camera: e.data?.camera || "Still",
        transition: e.data?.transition || "Cut",
        layers: [],
        code: e.code || "",
        dialogue: [],
        styles: [],
      };
      p.scenes.splice(ctx.i + 1, 0, newScene);
      break;
    }
    case "sound": {
      p.audio.push({
        id: uid(),
        name: e.name,
        kind: e.data?.kind || "music",
        src: "",
        scene: scene.id,
        start: 0,
        trim: 0,
        duration: Math.min(180, e.data?.duration || 12),
        volume: 0.8,
        fade: 0,
        loop: !!e.data?.loop,
        muted: false,
        prompt: {},
        code: e.code || "",
      });
      break;
    }
    case "dialogue": {
      scene.dialogue = (e.data?.lines || []).map((d: any) => ({ ...d, id: uid() }));
      break;
    }
    case "snippet": {
      copy(e.code);
      notice("Snippet copied to clipboard");
      return;
    }
  }
  ctx.edit(p);
  notice(`Placed “${e.name}” into the project`);
}

export function placeAssetIntoProject(asset: Asset, ctx: ReturnType<typeof useStudio>) {
  if (asset.kind === "audio") {
    const cue = {
      id: uid(), name: asset.name, kind: "music" as const, src: asset.src,
      scene: ctx.s.id, start: 0, trim: 0, duration: Math.max(1, lengthOf(ctx.p)),
      volume: 0.8, fade: 0, loop: false, muted: false, prompt: {},
    };
    ctx.edit({ audio: [...ctx.p.audio, cue] });
    ctx.show("Audio"); ctx.setFocus(cue.id);
    return;
  }
  const item = layer(asset.kind, asset.src, asset.name);
  ctx.add(item);
}

/* ---------------- element editor modal ---------------- */

export function ElementEditor({ e, onClose }: { e: LibraryElement; onClose: () => void }) {
  const [code, write] = useState(e.code);
  const [name, rename] = useState(e.name);
  const [tags, setTags] = useState((e.tags || []).join(", "));
  const [description, describe] = useState(e.description || "");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [ready, mark] = useState(false);
  const [aiNotes, setAiNotes] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMeta, setAiMeta] = useState("");
  const [choice, setChoice] = useState<BackendChoice>({ providerId: "", toolId: "", model: "" });
  const { open, p: project } = useStudio();
  const stage = stageForKind(e.kind);
  async function askAi() {
    setAiBusy(true);
    setAiMeta("");
    try {
      const r = await promptForElement({
        kind: e.kind,
        action: "revise",
        instructions: aiNotes || "Improve this element's motion and polish.",
        elementId: e.id,
        data: e.data || {},
        code: code || e.code,
        context: { element: e.name },
      });
      const out = await ai.generate({
        stage,
        prompt: r.prompt,
        instructions: aiNotes || undefined,
        providerId: choice.providerId || undefined,
        toolId: choice.toolId || undefined,
        model: choice.model || undefined,
        context: { projectId: project.id, element: e.name },
      });
      const text = out.text.trim();
      const fenced = /\`\`\`(?:python|py)?\s*\n([\s\S]*?)\`\`\`/.exec(text);
      const py = (fenced ? fenced[1] : text).trim();
      write(py);
      mark(false);
      setAiMeta((out.provider || out.tool || out.backend) + " · " + out.model + " · " + (out.elapsed_ms / 1000).toFixed(1) + "s");
      notice("AI reply loaded into the editor. Validate, then save as a new version.");
    } catch (err) {
      fail(errText(err));
    } finally {
      setAiBusy(false);
    }
  }
  const doc: LibraryElement = { ...e, code, name, tags: tags.split(",").map((t) => t.trim()).filter(Boolean), description };
  function invalidate() {
    mark(false);
    fail("");
  }
  async function validate() {
    wait(true);
    fail("");
    try {
      await api("elements/preview", { code, kind: CODE_KIND[e.kind] || e.kind, duration: 6, times: [0, 1, 2, 3, 4, 5] });
      mark(true);
    } catch (err) {
      fail(String(err));
    } finally {
      wait(false);
    }
  }
  async function save(asVersion: boolean) {
    wait(true);
    try {
      await updateElement(e.id, {
        name,
        code,
        tags: doc.tags,
        description,
      });
      notice("Element saved" + (asVersion ? " as a new version" : ""));
      onClose();
    } catch (err) {
      fail(String(err));
    } finally {
      wait(false);
    }
  }
  return (
    <Modal wide title={KIND_LABEL[e.kind] + " · " + e.name} close={onClose}>
      <div className="stack">
        <div className="labGrid">
          <div className="stack">
            <CodeMirror
              height="min(40vh,380px)"
              theme={document.documentElement.dataset.theme === "dark" ? "dark" : "light"}
              value={code}
              extensions={[python()]}
              onChange={(v) => {
                write(v);
                invalidate();
              }}
            />
            <Input label="Name" value={name} set={(v) => { rename(v); invalidate(); }} />
            <Input label="Tags (comma separated)" value={tags} set={(v) => { setTags(v); invalidate(); }} />
            <Area label="Description" value={description} set={(v) => { describe(v); invalidate(); }} rows={2} />
          </div>
          <div className="stack">
            <ElementPreview e={doc} />
            <p>{ready ? "Validated preview" : "Validate edits to refresh the preview."}</p>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="row wrap">
              <B onClick={() => copy(e.prompt)}><Copy /> Copy prompt</B>
              <B onClick={() => copy(code)}><FileJson2 /> Copy code</B>
            </div>
            <hr />
            <Area
              label="AI revision notes"
              value={aiNotes}
              set={setAiNotes}
              rows={2}
              placeholder="What should the model change? e.g. add a softer entrance…"
            />
            <div className="row wrap">
              <ModelPicker stage={stage} value={choice} onChange={setChoice} onManage={() => open(choice.toolId ? "tools" : "ai")} />
              <B className="primary" disabled={aiBusy} onClick={askAi}>
                <WandSparkles /> {aiBusy ? "Asking…" : "Ask AI to revise"}
              </B>
            </div>
            {aiMeta && <small className="muted">{aiMeta}</small>}
          </div>
        </div>
        <div className="row end">
          <small className="grow muted">Editing and saving produces a new version automatically.</small>
          <B disabled={busy} onClick={validate}><CheckCheck /> Validate</B>
          <B className="primary" disabled={busy || (!ready && code !== e.code)} onClick={() => save(true)}><Save /> Save</B>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- palette generator ---------------- */

export function PaletteGen({ onUse, onClose }: { onUse?: (colors: string[], name: string) => void; onClose: () => void }) {
  const { p, s } = useStudio();
  const [mode, setMode] = useState<"mood" | "image" | "style">("mood");
  const [text, write] = useState("calm ocean sunrise");
  const [colors, setColors] = useState<string[]>([]);
  const [desc, setDesc] = useState("");
  const [name, setName] = useState("Generated palette");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  async function run() {
    wait(true);
    fail("");
    try {
      let result;
      if (mode === "image") {
        pick(".png,.jpg,.jpeg,.webp", async (file) => {
          try {
            const r = await paletteFromImage(file);
            setColors(r.colors);
            setDesc(r.description);
          } catch (e) {
            fail(String(e));
          }
        });
        wait(false);
        return;
      } else if (mode === "style") {
        const style = p.styles.find((a: any) => a.id === s.style) || p.styles[0];
        result = await generatePalette("style", "", style);
      } else {
        result = await generatePalette("mood", text);
      }
      setColors(result.colors);
      setDesc(result.description);
      setName(text.slice(0, 40) + " palette");
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  async function saveToLibrary() {
    wait(true);
    try {
      const code = paletteCardCode(name, colors);
      const r = await promptForElement({
        kind: "palette",
        instructions: `Palette colors: ${colors.join(", ")}. Generated from ${mode} mode: ${text || "current style"}.`,
        data: { colors },
      });
      await createElement({ kind: "palette", name, code, prompt: r.prompt, data: { colors }, tags: ["generated"], description: desc });
      notice("Palette saved to the library");
      onClose();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Modal title="Generate a color palette" close={onClose}>
      <div className="stack">
        <div className="tabs">
          {(["mood", "image", "style"] as const).map((m) => (
            <B key={m} className={mode === m ? "current" : ""} onClick={() => setMode(m)}>
              {m === "mood" ? "From mood" : m === "image" ? "From image" : "From current style"}
            </B>
          ))}
        </div>
        {mode === "mood" && <Area label="Describe the mood" value={text} set={write} rows={2} />}
        <div className="row">
          <B className="primary" onClick={run} disabled={busy}><WandSparkles /> Generate</B>
        </div>
        {colors.length > 0 && (
          <>
            <div className="paletteSwatches" style={{ height: 84 }}>
              {colors.map((c, i) => (
                <div key={i} style={{ background: c, flex: 1 }} title={c} />
              ))}
            </div>
            <small>{desc} — {colors.join(" · ")}</small>
            <Input label="Palette name" value={name} set={setName} />
            <div className="row wrap">
              <B className="primary" onClick={saveToLibrary} disabled={busy}><Save /> Save to library</B>
              {onUse && <B onClick={() => { onUse(colors, name); onClose(); }}><Download /> Use in project</B>}
              <B onClick={() => copy(colors.join(", "))}><Copy /> Copy colors</B>
            </div>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export function paletteCardCode(name: string, colors: string[]) {
  const swatches = colors
    .map((c, i) => `    api.rect(${120 + i * 210}, 260, 190, 200, '${c}')`)
    .join("\n");
  return `# Palette preview card: ${name}.\ndef draw(canvas, t, progress, scene, api):\n    api.clear('#FFFCF4')\n    api.text("${name}", 640, 130, 44, '#29253B', True, 'center')\n${swatches}\n`;
}

/* ---------------- the library browser ---------------- */

export function Library({ variant = "panel" }: { variant?: "panel" | "page" }) {
  const studio = useStudio();
  const [kind, chooseKind] = useState<ElementKind | "assets">("assets");
  const [query, setQuery] = useState("");
  const [elements, setElements] = useState<LibraryElement[]>([]);
  const [selected, select] = useState<LibraryElement | null>(null);
  const [detail, setDetail] = useState<{ element: LibraryElement; versions: ElementVersion[] } | null>(null);
  const [versions, setVersions] = useState<ElementVersion[]>([]);
  const [editing, editElement] = useState<LibraryElement | null>(null);
  const [gen, openGen] = useState(false);
  const [creating, openCreate] = useState(false);
  const [error, fail] = useState("");
  const [assetQuery, setAssetQuery] = useState("");
  const [assetKind, setAssetKind] = useState("all");
  const [assetDetail, setAssetDetail] = useState<Asset | null>(null);

  async function refresh() {
    try {
      const list = await listElements(kind);
      setElements(list);
    } catch (e) {
      fail(String(e));
    }
  }
  useEffect(() => {
    if (kind !== "assets") refresh();
    else fail("");
    select(null);
    setDetail(null);
  }, [kind]);
  const shown = elements.filter(
    (a) =>
      !query ||
      a.name.toLowerCase().includes(query.toLowerCase()) ||
      a.tags.some((t) => t.includes(query.toLowerCase())),
  );

  async function openDetail(e: LibraryElement) {
    select(e);
    try {
      const d = await getElement(e.id);
      setDetail(d);
      setVersions(d.versions);
    } catch {
      setDetail({ element: e, versions: [] });
    }
  }

  const kindOptions = KINDS;
  const visibleAssets = studio.assets.filter((a) =>
    (assetKind === "all" || a.kind === assetKind) &&
    (!assetQuery || `${a.name} ${a.source} ${a.license}`.toLowerCase().includes(assetQuery.toLowerCase()))
  );
  function dragAsset(e: React.DragEvent, asset: Asset) {
    e.dataTransfer.setData("application/x-motionstudio-asset", JSON.stringify(asset));
    e.dataTransfer.effectAllowed = "copy";
  }

  return (
    <div className={"stack libraryBrowser" + (variant === "page" ? " page" : "")}>
      {variant==="panel"?<Select<ElementKind|"assets"> label="Library" value={kind} options={[["assets","Media assets ("+studio.assets.length+")"],...kindOptions]} set={v=>{chooseKind(v);setQuery("");setAssetDetail(null)}}/>:<div className="row wrap">
        <div className="tabs libraryTabs">
          <B className={kind === "assets" ? "current" : ""} onClick={() => chooseKind("assets")}>Assets <small>{studio.assets.length}</small></B>
          {kindOptions.map(([k, label]) => (
            <B key={k} className={kind === k ? "current" : ""} onClick={() => chooseKind(k)}>
              {label}
            </B>
          ))}
        </div>
      </div>}
      {kind === "assets" ? <div className="row wrap libraryFilters">
        <Search />
        <input className="grow" aria-label="Search assets" placeholder="Search assets" value={assetQuery} onChange={(e) => setAssetQuery(e.target.value)} />
        <Select label="Type" value={assetKind} options={[["all", "All media"], ["image", "Images"], ["video", "Video"], ["audio", "Audio"]]} set={setAssetKind} />
        <B className="primary" onClick={() => studio.upload()}><Plus /> Import media</B>
      </div> : <div className="row wrap">
        <Search />
        <input
          className="grow"
          placeholder={"Search " + KIND_LABEL[kind].toLowerCase() + "s…"}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {kind === "palette" && (
          <B className="bordered" onClick={() => openGen(true)}><WandSparkles /> Generate palette</B>
        )}
        <B
          className="bordered"
          onClick={async () => {
            try {
              const ref = await referenceFor(kind);
              copy(ref.code);
              notice("Reference code copied");
            } catch (e) {
              notice(String(e));
            }
          }}
        >
          <Copy /> Copy reference code
        </B>
        <B className="bordered" onClick={() => openCreate(true)}><Plus /> New {KIND_LABEL[kind].toLowerCase()}</B>
      </div>}
      {error && <p className="error">{error}</p>}
      {kind === "assets" ? <div className={variant === "page" ? "libraryGrid" : "libraryList"}>
        {visibleAssets.map((a) => <article key={a.src} className="libraryCard assetCard" draggable onDragStart={(ev) => dragAsset(ev, a)}>
          <button className="assetThumb" onClick={() => setAssetDetail(a)} aria-label={`Preview and inspect ${a.name}`}>
            {a.kind === "image" ? <img src={a.src} alt="" loading="lazy" /> : a.kind === "video" ? <video src={a.src} muted preload="metadata" /> : <span className="assetAudioGlyph">♫</span>}
          </button>
          <div className="assetCardInfo"><span className="badge kind">{a.kind}</span><strong className="truncate">{a.name}</strong><small className="muted truncate">{a.source || "Local asset"} · {a.license || "License not recorded"}</small></div>
          <div className="row libraryCardActions"><B className="primary" onClick={() => placeAssetIntoProject(a, studio)}>Add to scene</B><B onClick={() => setAssetDetail(a)}>Details</B></div>
        </article>)}
        {!visibleAssets.length && <div className="libraryEmpty"><LibraryIcon /><strong>{assetQuery ? "No matching media" : "Your media library is empty"}</strong><span>Import images, video or audio, then add them to the selected scene or drag them to the timeline.</span></div>}
      </div> : <div className={variant === "page" ? "libraryGrid" : "libraryList"}>
        {shown.map((e) => (
          <div key={e.id} className={"libraryCard" + (selected?.id === e.id ? " active" : "")} draggable onDragStart={(ev) => { ev.dataTransfer.setData("application/x-motionstudio-element", JSON.stringify(e)); ev.dataTransfer.effectAllowed = "copy"; }}>
            <button className="libraryCardMain" onClick={() => (selected?.id === e.id ? select(null) : openDetail(e))}>
              <span className="badge kind">{KIND_LABEL[e.kind]}</span>
              {e.kind === "palette" ? (
                <span className="paletteSwatches tiny">
                  {(e.data?.colors || []).slice(0, 5).map((c: string, i: number) => (
                    <i key={i} style={{ background: c }} />
                  ))}
                </span>
              ) : e.origin === "builtin" ? (
                <span className="badge origin">built-in</span>
              ) : null}
              <strong className="truncate">{e.name}</strong>
              <small className="muted truncate">{e.tags.join(" · ") || e.description?.slice(0, 60)}</small>
              <small className="muted">v{e.version} · {e.origin}</small>
            </button>
            <div className="row libraryCardActions">
              <B tip="Place into project" className="primary" onClick={() => placeIntoProject(e, {...studio,targetLayerId:studio.l?.id})}><Download /></B>
              <B tip="Edit code" onClick={() => editElement(e)}><Save /></B>
              <B
                tip="Copy prompt"
                onClick={() => {
                  copy(e.prompt);
                  notice("Prompt copied");
                }}
              >
                <Copy />
              </B>
            </div>
          </div>
        ))}
        {!shown.length && <p className="muted">No {KIND_LABEL[kind].toLowerCase()}s yet. Create one or import from a project.</p>}
      </div>}
      {kind === "assets" && assetDetail && <section className="libraryDetail stack">
        <div className="row"><strong className="grow">Asset details</strong><B onClick={() => setAssetDetail(null)}>Close</B></div>
        {assetDetail.kind === "image" ? <img className="assetDetailPreview" src={assetDetail.src} alt={assetDetail.name} /> : assetDetail.kind === "video" ? <video className="assetDetailPreview" controls src={assetDetail.src} /> : <audio controls src={assetDetail.src} />}
        {(["name", "source", "license", "prompt"] as const).map((key) => <Input key={key} label={key} value={assetDetail[key]} set={(value) => setAssetDetail({ ...assetDetail, [key]: value })} />)}
        <div className="row"><small className="muted grow">Stored locally · {assetDetail.kind}</small><B className="primary" onClick={async () => { try { await api("assets", assetDetail, "PUT"); await studio.refresh(); setAssetDetail(null); notice("Asset details saved"); } catch (err) { notice(String(err)); } }}>Save details</B></div>
      </section>}

      {detail && selected && (
        <details open className="libraryDetail">
          <summary>
            <LibraryIcon /> {selected.name}
            <button className="btn" onClick={(e) => { e.preventDefault(); select(null); }}>Close</button>
          </summary>
          <div className="stack">
            <ElementPreview e={detail.element} height={variant === "page" ? 320 : 220} />
            <div className="tabs">
              <B className="current">Prompt</B>
            </div>
            <textarea readOnly rows={8} value={detail.element.prompt} />
            <div className="row wrap">
              <B onClick={() => copy(detail.element.prompt)}><Copy /> Copy prompt</B>
              <B onClick={() => copy(detail.element.code)}><FileJson2 /> Copy code</B>
              <B onClick={() => editElement(detail.element)}><Save /> Edit code</B>
              <B
                onClick={async () => {
                  try {
                    await saveVersion(detail.element.id, detail.element.name + " v" + detail.element.version);
                    const vs = await elementVersions(detail.element.id);
                    setVersions(vs);
                    notice("Version saved");
                  } catch (e) {
                    notice(String(e));
                  }
                }}
              >
                <History /> Save as new version
              </B>
              <B
                tip="Copy element as reference"
                onClick={async () => {
                  const ref = await referenceFor(kind);
                  copy(ref.code);
                  notice("Reference code copied");
                }}
              >
                <Copy /> Reference code
              </B>
              {detail.element.origin !== "builtin" && (
                <B
                  onClick={async () => {
                    studio.confirm("Delete “" + detail.element.name + "” from the library?", async () => {
                      try {
                        await deleteElement(detail.element.id);
                        refresh();
                        select(null);
                      } catch (e) {
                        notice(String(e));
                      }
                    });
                  }}
                >
                  <Trash2 /> Delete
                </B>
              )}
            </div>
            <ElementVersions
              id={detail.element.id}
              versions={versions}
              onRestore={async (vid) => {
                try {
                  await restoreVersion(detail.element.id, vid);
                  openDetail(await getElement(detail.element.id).then((d) => d.element));
                  refresh();
                } catch (e) {
                  notice(String(e));
                }
              }}
            />
          </div>
        </details>
      )}

      {editing && <ElementEditor e={editing} onClose={() => { editElement(null); refresh(); }} />}
      {gen && <PaletteGen onClose={() => { openGen(false); refresh(); }} />}
      {creating && kind !== "assets" && (
        <NewElement
          kind={kind}
          onClose={() => {
            openCreate(false);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function ElementVersions({ id, versions, onRestore }: { id: string; versions: ElementVersion[]; onRestore: (vid: string) => void }) {
  if (!versions.length) return <p className="muted">No versions yet. Editing and saving creates one automatically.</p>;
  return (
    <details className="versionList">
      <summary><History /> {versions.length} versions</summary>
      <div className="stack">
        {versions.map((v) => (
          <div className="row versionRow" key={v.id}>
            <small className="grow truncate">v{v.version} · {v.name} · {stamp(v.created)}</small>
            <B onClick={() => copy(v.code)}><Copy /></B>
            <B className="primary" onClick={() => onRestore(v.id)}><RotateCcw /> Restore</B>
          </div>
        ))}
      </div>
    </details>
  );
}

function NewElement({ kind, onClose }: { kind: ElementKind; onClose: () => void }) {
  const [name, setName] = useState("New " + KIND_LABEL[kind].toLowerCase());
  const [code, write] = useState("");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  useEffect(() => {
    referenceFor(kind)
      .then((ref) => write(ref.code))
      .catch(() => {});
  }, [kind]);
  async function create() {
    wait(true);
    fail("");
    try {
      const r = await promptForElement({ kind, instructions: `Create a new ${KIND_LABEL[kind]} named ${name}.` });
      await createElement({ kind, name, code, prompt: r.prompt });
      notice("Created " + name);
      onClose();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Modal wide title={"New " + KIND_LABEL[kind].toLowerCase()} close={onClose}>
      <div className="stack">
        <Input label="Name" value={name} set={setName} />
        <CodeMirror
          height="min(40vh,380px)"
          theme={document.documentElement.dataset.theme === "dark" ? "dark" : "light"}
          value={code}
          extensions={[python()]}
          onChange={write}
        />
        {error && <p className="error">{error}</p>}
        <div className="row end">
          <B className="primary" disabled={busy} onClick={create}><Plus /> Create</B>
        </div>
      </div>
    </Modal>
  );
}
