export type Layer = {
  wink?:boolean;
  origin?:string;
  code?:string;
  id: string;
  name: string;
  type: "text" | "image" | "video" | "circle" | "box" | "character";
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
  language?:string;
  speed?:number;
  audio?:string;
  id: string;
  speaker: string;
  text: string;
  direction: string;
  start: number;
  voice: string;
};
export type Scene = {
  part?:string;
  code?:string;
  id: string;
  name: string;
  duration: number;
  background: string;
  style: string;
  styles: string[]; // secondary art styles (REQ STYLE-2)
  camera: "Still" | "Push in" | "Pull out" | "Pan left" | "Pan right";
  transition: "Cut" | "Fade" | "Wipe" | "Wipe up" | "Curtain" | "Iris";
  prompt: string;
  voice: string;
  caption: string;
  layers: Layer[];
  dialogue: DialogueLine[]; // REQ DLG-1
};
export type Style = {
  code?:string;
  id: string;
  name: string;
  description: string;
  background: string;
  colors: string[];
  font: Layer["font"];
  guidance: string;
  source: string;
};
export type Preset = {
  code?:string;
  id: string;
  name: string;
  kind: "motion" | "effect";
  action: string;
  duration: number;
  delay: number;
  easing: "linear" | "ease-out" | "ease-in-out";
  intensity: number;
  loop: boolean;
  frames: {
    time: number;
    x: number;
    y: number;
    scale: number;
    rotation: number;
    opacity: number;
  }[];
};
export type Cue = {
  code?:string;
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
export type StoryNote = { id:string; sceneId:string; time:number; x:number; y:number; text:string; include:boolean };
export type StoryPlan = { kokoroVoice?:string; kokoroSpeed?:number; skill?:string; brief:string; script:string; language:string; targetSeconds:number; refs:string[]; notes:StoryNote[] };
export type Project = {
  seriesId?:string;
  seriesName?:string;
  plan?:StoryPlan;
  quality?:"auto"|"draft"|"high"|"master";
  crf?:number|null;
  captionCues?:import("./captions").CaptionCue[];
  captionStyle?:string;
  captionStyles?:import("./captions").CaptionStyle[];
  code?:string;
  version: 1;
  id: string;
  name: string;
  tags: string[];
  archived: boolean;
  width: number;
  height: number;
  fps: number;
  mode: Mode; // REQ MODE-1: workspace mode persisted per project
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
export const uid = () => crypto.randomUUID().slice(0, 12);
export const line = (
  text = "",
  speaker = "",
  start = 0,
): DialogueLine => ({
  id: uid(),
  speaker,
  text,
  direction: "",
  start,
  voice: "",
});
export const lengthOf = (p: Project) =>
  p.scenes.reduce((a, s) => a + s.duration, 0);
export const startOf = (p: Project, i: number) =>
  p.scenes.slice(0, i).reduce((a, s) => a + s.duration, 0);
export const clock = (sec: number) =>
  [Math.floor(sec / 60), Math.floor(sec % 60)]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
export const layer = (type: Layer["type"], src = "", name = ""): Layer => ({
  id: uid(),
  type,
  name: name || "New " + type,
  src,
  text: type === "text" ? "New title" : "",
  x: 50,
  y: 50,
  size: type === "text" ? 9 : 24,
  rotation: 0,
  opacity: 1,
  color: "#ffffff",
  font: "Georgia",
  motion: "",
  effect: "",
  hidden: false,
});
