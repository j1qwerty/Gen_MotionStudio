import { createContext, useContext } from "react";
import type { Project, Scene, Layer, Asset, Job } from "./model";
export type Scope = {
  script?:boolean; fresh?:string;
  group:
    | "project"
    | "scenes"
    | "layers"
    | "presets"
    | "styles"
    | "characters"
    | "audio"
    | "templates"
    | "assets";
  id?: string;
};
export type Studio = {
  p: Project;
  s: Scene;
  l: Layer | undefined;
  i: number;
  time: number;
  playing: boolean;
  solo:string;
  setSolo:(id:string)=>void;
  play: (on: boolean) => void;
  seek: (t: number) => void;
  edit: (patch: Partial<Project>, merge?: string) => void;
  scene: (patch: Partial<Scene>) => void;
  change: (patch: Partial<Layer>, id?: string) => void;
  add: (l: Layer) => void;
  addScene: (s?: Scene, at?: number) => void;
  remove: () => void;
  select: (id: string) => void;
  panel: string;
  show: (v: string) => void;
  modal: string;
  open: (v: string) => void;
  assist: (scope?: Scope, code?: boolean) => void;
  assets: Asset[];
  refresh: () => Promise<void>;
  upload: (use?: (a: Asset) => void) => void;
  projects: Project[];
  switchTo: (p: Project) => void;
  create: (p: Project) => Promise<void>;
  save: () => Promise<void>;
  jobs: Job[];
  updateJobs: () => Promise<void>;
  voices: string[];
  ffmpeg: boolean;
  focus: string;
  setFocus: (v: string) => void;
  confirm: (message: string, action: () => void) => void;
};
export const Store = createContext<Studio>(null!);
export const useStudio = () => useContext(Store);
export const cameras = [
  "Still",
  "Push in",
  "Pull out",
  "Pan left",
  "Pan right",
] as const;
export const transitions = ["Cut", "Fade", "Wipe", "Wipe up", "Curtain", "Iris"] as const;
export const fonts = ["Georgia", "Arial", "Impact"] as const;
export const stamp = (s: string) =>
  new Date(s).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export function replaceSource(p: Project, old: string, next: string) {
  return JSON.parse(
    JSON.stringify(p, (k, v) =>
      ["src", "background"].includes(k) && v === old ? next : v,
    ),
  ) as Project;
}
