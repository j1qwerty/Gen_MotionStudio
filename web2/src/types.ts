export type LayerType = "text" | "image" | "video" | "circle" | "box" | "character";

export type Layer = {
  origin?: string;
  code?: string;
  id: string;
  name: string;
  type: LayerType;
  text: string;
  src: string;
  x: number;
  y: number;
  size: number;
  rotation: number;
  opacity: number;
  color: string;
  font: "Georgia" | "Arial" | "Impact";
  motion: string;
  effect: string;
  hidden: boolean;
};

export type DialogueLine = {
  id: string;
  speaker: string;
  text: string;
  direction: string;
  start: number;
  voice: string;
};

export type Scene = {
  code?: string;
  id: string;
  name: string;
  duration: number;
  background: string;
  style: string;
  styles: string[];
  camera: "Still" | "Push in" | "Pull out" | "Pan left" | "Pan right";
  transition: "Cut" | "Fade" | "Wipe";
  prompt: string;
  voice: string;
  caption: string;
  layers: Layer[];
  dialogue: DialogueLine[];
};

export type Style = {
  code?: string;
  id: string;
  name: string;
  description: string;
  background: string;
  colors: string[];
  font: Layer["font"];
  guidance: string;
  source: string;
};

export type PresetKeyframe = {
  time: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
};

export type Preset = {
  code?: string;
  id: string;
  name: string;
  kind: "motion" | "effect";
  action: string;
  duration: number;
  delay: number;
  easing: "linear" | "ease-out" | "ease-in-out";
  intensity: number;
  loop: boolean;
  frames: PresetKeyframe[];
};

export type Cue = {
  code?: string;
  id: string;
  name: string;
  kind: "music" | "voice" | "sound";
  src: string;
  scene: string;
  start: number;
  trim: number;
  duration: number;
  volume: number;
  fade: number;
  loop: boolean;
  muted: boolean;
  prompt: Record<string, string>;
};

export type Mode = "code" | "mixed" | "video";

export type Project = {
  code?: string;
  version: 1;
  id: string;
  name: string;
  tags: string[];
  archived: boolean;
  width: number;
  height: number;
  fps: number;
  mode: Mode;
  styles: Style[];
  scenes: Scene[];
  presets: Preset[];
  characters: Layer[];
  templates: Scene[];
  audio: Cue[];
  speech: boolean;
  voice: string;
  captions: boolean;
  markers: number[];
};

export type Asset = {
  src: string;
  name: string;
  kind: "image" | "video" | "audio";
  source: string;
  license: string;
  prompt: string;
  created: string;
  missing: boolean;
};

export type Job = {
  id: string;
  project: Project;
  scene: string;
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  progress: number;
  message: string;
  created: string;
  eta: number;
  files: string[];
};

export type Revision = {
  id: string;
  name: string;
  created: string;
  project: Project;
};

export type ElementKind =
  | "style"
  | "palette"
  | "character"
  | "scene"
  | "animation"
  | "effect"
  | "sound"
  | "dialogue"
  | "snippet";

export type LibraryElement = {
  id: string;
  kind: ElementKind;
  name: string;
  tags: string[];
  description: string;
  prompt: string;
  code: string;
  data: Record<string, any>;
  origin: "builtin" | "user";
  source: string;
  created: string;
  updated: string;
  version: number;
};

export type ElementVersion = {
  id: string;
  name: string;
  created: string;
  version: number;
  prompt: string;
  code: string;
  data: Record<string, any>;
  tags: string[];
  description: string;
};

export type DrawOp = [string, ...any[]];
export type FrameRow = Record<string, any>;

export type ProviderKind = "openai" | "anthropic" | "ollama" | "lmstudio" | "custom";
export type KindPreset = {
  label: string;
  baseUrl: string;
  protocol: string;
  needsKey: boolean;
};
export type Provider = {
  id: string;
  name: string;
  kind: ProviderKind;
  baseUrl: string;
  apiKey: string;
  hasKey: boolean;
  enabled: boolean;
  notes: string;
  created: string;
  models: number;
};
export type ModelInfo = {
  id: string;
  starred: boolean;
  source: "fetched" | "manual";
  added: string;
};
export type StageDefault = {
  backend: string;
  providerId: string;
  toolId: string;
  model: string;
};
export type StageInfo = {
  id: string;
  label: string;
  kinds: string[];
  default: StageDefault | null;
};
export type BackendChoice = {
  providerId: string;
  toolId: string;
  model: string;
};

export type ToolKind = "claude" | "codex" | "opencode" | "gemini" | "antigravity" | "custom";
export type ToolPreset = {
  label: string;
  exe: string;
  baseArgs: string[];
  promptVia: string;
  modelFlag: string;
  listModels: boolean;
};
export type ExternalTool = {
  id: string;
  name: string;
  kind: ToolKind;
  path: string;
  args: string;
  template: string;
  modelFlag: string;
  timeoutSec: number;
  enabled: boolean;
  notes: string;
  created: string;
  models: number;
};
export type ToolSummary = {
  id: string;
  name: string;
  kind: string;
  path: string;
  enabled: boolean;
  notes: string;
  models: number;
};
export type ToolModelInfo = ModelInfo;

export type AiConfig = {
  providers: Provider[];
  kinds: Record<ProviderKind, KindPreset>;
  models: Record<string, ModelInfo[]>;
  stages: StageInfo[];
  default: StageDefault | null;
  status: { providers: number; enabled: number; stages: number; anyDefault: boolean };
  tools?: ToolSummary[];
  toolKinds?: Record<string, { label: string; exe: string; modelFlag: string }>;
  toolModels?: Record<string, ToolModelInfo[]>;
  toolsStatus?: { tools: number; toolsEnabled: number };
};

export type DialogueLineSuggestion = {
  speaker: string;
  text: string;
  direction: string;
  start: number;
};

export type GenerateResult = {
  text: string;
  backend: string;
  providerId?: string;
  provider?: string;
  toolId?: string;
  tool?: string;
  model: string;
  stage: string;
  elapsed_ms: number;
  usage?: Record<string, unknown>;
  lines?: DialogueLineSuggestion[];
  error?: string;
};

export type WorkspaceTab =
  | "studio"
  | "scenes"
  | "characters"
  | "styles"
  | "palettes"
  | "animations"
  | "effects"
  | "sounds"
  | "dialogue"
  | "snippets"
  | "automation"
  | "renders";

export type ModalId =
  | ""
  | "projects"
  | "settings"
  | "export"
  | "ai-settings"
  | "commands"
  | "help";

export type HealthInfo = {
  ffmpeg: boolean;
  voices: string[];
};
