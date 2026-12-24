import type { Project, Scene, Layer, DialogueLine, Cue, ElementKind } from "../types";

export const uid = () => crypto.randomUUID().slice(0, 12);

export const lengthOf = (p: Project) =>
  p.scenes.reduce((acc, s) => acc + (Number(s.duration) || 0), 0);

export const startOf = (p: Project, index: number) =>
  p.scenes.slice(0, Math.max(0, index)).reduce((acc, s) => acc + (Number(s.duration) || 0), 0);

export const clock = (sec: number) => {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export const timecode = (sec: number, fps = 30) => {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  const f = Math.floor((safe % 1) * fps);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(f).padStart(2, "0")}`;
};

export const formatStamp = (iso: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const newDialogueLine = (text = "", speaker = "", start = 0): DialogueLine => ({
  id: uid(),
  speaker,
  text,
  direction: "",
  start,
  voice: "",
});

export const newLayer = (type: Layer["type"], src = "", name = ""): Layer => ({
  id: uid(),
  type,
  name: name || `New ${type}`,
  src,
  text: type === "text" ? "New title" : "",
  x: 50,
  y: 50,
  size: type === "text" ? 9 : type === "character" ? 36 : 24,
  rotation: 0,
  opacity: 1,
  color: type === "text" ? "#f4f4f6" : "#8b5cf6",
  font: "Georgia",
  motion: "",
  effect: "",
  hidden: false,
});

export const newScene = (name = "New scene", duration = 5): Scene => ({
  id: uid(),
  name,
  duration,
  background: "#11101d",
  style: "",
  styles: [],
  camera: "Still",
  transition: "Fade",
  prompt: "",
  voice: "",
  caption: "",
  layers: [],
  dialogue: [],
});

export const newCue = (name = "New audio cue", kind: Cue["kind"] = "music"): Cue => ({
  id: uid(),
  name,
  kind,
  src: "",
  scene: "",
  start: 0,
  trim: 0,
  duration: 8,
  volume: 0.8,
  fade: 0.5,
  loop: false,
  muted: false,
  prompt: {},
});

export const cloneDeep = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

export const replaceSource = (p: Project, oldSrc: string, nextSrc: string): Project =>
  JSON.parse(
    JSON.stringify(p, (k, v) => ((k === "src" || k === "background") && v === oldSrc ? nextSrc : v)),
  ) as Project;

export function copyText(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  }
  const el = document.createElement("textarea");
  el.value = text;
  el.style.position = "fixed";
  el.style.left = "-9999px";
  document.body.appendChild(el);
  el.select();
  document.execCommand("copy");
  document.body.removeChild(el);
  return Promise.resolve();
}

export function downloadText(content: string, filename: string, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Extract Python code from an LLM reply (strips ```python fences if present). */
export function extractPythonCode(raw: string): string {
  const trimmed = raw.trim();
  const fence = trimmed.match(/```(?:python|py)?\s*\r?\n([\s\S]*?)```/i);
  if (fence && fence[1]) return fence[1].trim() + "\n";
  return trimmed;
}

/** Extract JSON payload from an LLM reply (strips ```json fences if present). */
export function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fence = trimmed.match(/```(?:json)?\s*\r?\n([\s\S]*?)```/i);
  if (fence && fence[1]) return fence[1].trim();
  return trimmed;
}

export function stageForKind(kind: ElementKind | string): string {
  const map: Record<string, string> = {
    style: "style",
    palette: "palette",
    character: "character",
    scene: "scene",
    animation: "animation",
    effect: "effect",
    sound: "sound",
    dialogue: "dialogue",
    snippet: "scene",
    video: "video",
  };
  return map[kind] || "scene";
}

export function codeKindForElement(kind: ElementKind | string): "draw" | "motion" | "audio" {
  if (kind === "animation" || kind === "motion") return "motion";
  if (kind === "sound" || kind === "audio") return "audio";
  return "draw";
}

export const STAGE_LABELS: Record<string, string> = {
  character: "Character create / edit",
  scene: "Scene",
  animation: "Animation (motion preset)",
  effect: "Effect",
  style: "Art style",
  palette: "Color palette",
  sound: "Sound / score",
  dialogue: "Dialogue",
  video: "Full-video generation",
  patch: "Patch / apply review",
};

export const ELEMENT_META: Record<
  ElementKind,
  { label: string; singular: string; tab: string; color: string; description: string }
> = {
  scene: {
    label: "Scenes",
    singular: "Scene",
    tab: "scenes",
    color: "#8b5cf6",
    description: "Reusable scene templates & full-frame Python motion programs",
  },
  character: {
    label: "Characters",
    singular: "Character",
    tab: "characters",
    color: "#ec4899",
    description: "Code-drawn & image characters with idle motion and expressive details",
  },
  style: {
    label: "Styles & BGs",
    singular: "Style",
    tab: "styles",
    color: "#06b6d4",
    description: "Visual art styles, dynamic code backgrounds, typography & guidance",
  },
  palette: {
    label: "Palettes",
    singular: "Palette",
    tab: "palettes",
    color: "#f59e0b",
    description: "Color palettes with mood, style & image extraction generators",
  },
  animation: {
    label: "Animations",
    singular: "Animation",
    tab: "animations",
    color: "#10b981",
    description: "Keyframe & animate() code presets for motion choreography",
  },
  effect: {
    label: "Effects",
    singular: "Effect",
    tab: "effects",
    color: "#f43f5e",
    description: "Overlay particles, glow, grain, outlines & custom draw() effects",
  },
  sound: {
    label: "Sounds",
    singular: "Sound",
    tab: "sounds",
    color: "#6366f1",
    description: "Procedural score() music/SFX synthesis & audio generation prompts",
  },
  dialogue: {
    label: "Dialogue",
    singular: "Dialogue",
    tab: "dialogue",
    color: "#14b8a6",
    description: "Per-scene spoken scripts, voice directions & AI dialogue generation",
  },
  snippet: {
    label: "Snippets",
    singular: "Snippet",
    tab: "snippets",
    color: "#a855f7",
    description: "Reusable Python helpers, easing curves & motion building blocks",
  },
};

export const TOOL_KIND_LABELS: Record<string, string> = {
  claude: "Claude Code",
  codex: "Codex CLI",
  opencode: "OpenCode CLI",
  gemini: "Gemini CLI",
  antigravity: "Antigravity (agy)",
  custom: "Custom CLI",
};

export function emitToast(message: string, tone: "info" | "success" | "error" = "info") {
  window.dispatchEvent(new CustomEvent("ms:toast", { detail: { message, tone } }));
}

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

export function hexToContrast(hex: string): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "#ffffff";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.58 ? "#111115" : "#ffffff";
}
