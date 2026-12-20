import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  AiConfig,
  Asset,
  BackendChoice,
  Cue,
  ElementKind,
  ExternalTool,
  HealthInfo,
  Job,
  Layer,
  LibraryElement,
  ModalId,
  Preset,
  Project,
  Scene,
  Style,
  ToolKind,
  ToolPreset,
  WorkspaceTab,
} from "../types";
import { api } from "../lib/api";
import {
  cloneDeep,
  emitToast,
  lengthOf,
  newCue,
  newLayer,
  newScene,
  startOf,
  uid,
} from "../lib/utils";

type SaveState = "saved" | "saving" | "dirty" | "error";

export type StudioContextValue = {
  // Boot state
  loading: boolean;
  bootError: string;
  reloadAll: () => Promise<void>;

  // Navigation & UI
  activeTab: WorkspaceTab;
  setActiveTab: (tab: WorkspaceTab) => void;
  selectedElementId: Record<string, string>;
  setSelectedElementId: (kind: string, id: string) => void;
  jumpToElement: (kind: ElementKind, id?: string) => void;
  modal: ModalId;
  setModal: (m: ModalId) => void;
  theme: "dark" | "light";
  toggleTheme: () => void;

  // Projects
  projects: Project[];
  project: Project;
  switchProject: (id: string) => void;
  createProject: (p: Project) => Promise<void>;
  refreshProjects: () => Promise<void>;

  // Active scene / layer / timeline
  sceneIndex: number;
  scene: Scene;
  selectedLayerId: string;
  layer: Layer | undefined;
  selectLayer: (id: string) => void;
  time: number;
  seek: (t: number) => void;
  playing: boolean;
  setPlaying: (v: boolean | ((old: boolean) => boolean)) => void;
  loop: boolean;
  setLoop: (v: boolean) => void;
  muted: boolean;
  setMuted: (v: boolean) => void;
  soloCueId: string;
  setSoloCueId: (id: string) => void;
  previewQuality: "fast" | "accurate";
  setPreviewQuality: (q: "fast" | "accurate") => void;

  // Project mutations with undo/redo & autosave
  mutateProject: (updater: (draft: Project) => Project, options?: { skipHistory?: boolean }) => void;
  patchProject: (patch: Partial<Project>) => void;
  patchScene: (patch: Partial<Scene>, sceneId?: string) => void;
  patchLayer: (patch: Partial<Layer>, layerId?: string) => void;
  addLayer: (l: Layer) => void;
  removeLayer: (layerId?: string) => void;
  addScene: (s?: Scene, atIndex?: number) => void;
  deleteScene: (sceneId: string) => void;
  duplicateScene: (sceneId: string) => void;
  reorderScenes: (fromIndex: number, toIndex: number) => void;
  insertElementIntoProject: (el: LibraryElement, options?: { asNewScene?: boolean }) => void;

  // Undo / Redo / Save
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  saveNow: () => Promise<void>;
  saveState: SaveState;
  saveError: string;

  // Global Library Elements
  elements: LibraryElement[];
  elementsLoading: boolean;
  refreshElements: () => Promise<void>;
  upsertElementLocal: (el: LibraryElement) => void;
  removeElementLocal: (id: string) => void;

  // Media assets & Jobs & Health
  assets: Asset[];
  refreshAssets: () => Promise<void>;
  jobs: Job[];
  refreshJobs: () => Promise<void>;
  health: HealthInfo;

  // AI Providers & External CLIs
  aiConfig: AiConfig | null;
  externalTools: ExternalTool[];
  toolPresets: Record<ToolKind, ToolPreset>;
  refreshAiConfig: () => Promise<void>;
  activeBackendChoice: (stage?: string) => BackendChoice;

  // Confirm helper
  confirmAction: (message: string, onConfirm: () => void, confirmLabel?: string) => void;
  confirmState: { message: string; confirmLabel: string; onConfirm: () => void } | null;
  closeConfirm: () => void;
};

const StudioContext = createContext<StudioContextValue | null>(null);

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error("useStudio must be used inside StudioProvider");
  return ctx;
}

export function StudioProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState("");

  const [theme, setTheme] = useState<"dark" | "light">(() => {
    const saved = localStorage.getItem("ms_web2_theme");
    return saved === "light" ? "light" : "dark";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("ms_web2_theme", theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === "dark" ? "light" : "dark"));
  }, []);

  // Default landing tab is ALWAYS Studio!
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("studio");
  const [selectedElementId, setSelectedElementMap] = useState<Record<string, string>>({});
  const [modal, setModal] = useState<ModalId>("");

  const [projects, setProjects] = useState<Project[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [history, setHistory] = useState<{ past: Project[]; future: Project[] }>({ past: [], future: [] });

  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState("");
  const saveTimerRef = useRef<number | null>(null);
  const latestProjectRef = useRef<Project | null>(null);

  const [selectedLayerId, setSelectedLayerId] = useState("");
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [muted, setMuted] = useState(false);
  const [soloCueId, setSoloCueId] = useState("");
  const [previewQuality, setPreviewQuality] = useState<"fast" | "accurate">("accurate");

  const [elements, setElements] = useState<LibraryElement[]>([]);
  const [elementsLoading, setElementsLoading] = useState(false);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [health, setHealth] = useState<HealthInfo>({ ffmpeg: false, voices: [] });

  const [aiConfig, setAiConfig] = useState<AiConfig | null>(null);
  const [externalTools, setExternalTools] = useState<ExternalTool[]>([]);
  const [toolPresets, setToolPresets] = useState<Record<ToolKind, ToolPreset>>({} as Record<ToolKind, ToolPreset>);

  const [confirmState, setConfirmState] = useState<{
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  const refreshProjects = useCallback(async () => {
    const list = await api.listProjects();
    setProjects(list);
  }, []);

  const refreshElements = useCallback(async () => {
    setElementsLoading(true);
    try {
      const list = await api.listElements();
      setElements(list);
    } finally {
      setElementsLoading(false);
    }
  }, []);

  const refreshAssets = useCallback(async () => {
    try {
      setAssets(await api.listAssets());
    } catch {
      // non-fatal
    }
  }, []);

  const refreshJobs = useCallback(async () => {
    try {
      setJobs(await api.listJobs());
    } catch {
      // non-fatal
    }
  }, []);

  const refreshAiConfig = useCallback(async () => {
    try {
      const [cfg, tl] = await Promise.all([api.aiConfig(), api.toolsList()]);
      setAiConfig(cfg);
      setExternalTools(tl.tools);
      setToolPresets(tl.kinds);
    } catch {
      // optional subsystem
    }
  }, []);

  const reloadAll = useCallback(async () => {
    setLoading(true);
    setBootError("");
    try {
      const [projList, elList, assetList, jobList, healthRes] = await Promise.all([
        api.listProjects(),
        api.listElements().catch(() => [] as LibraryElement[]),
        api.listAssets().catch(() => [] as Asset[]),
        api.listJobs().catch(() => [] as Job[]),
        api.health().catch(() => ({ ffmpeg: false, voices: [] })),
      ]);
      if (!projList.length) {
        throw new Error("No projects found in the database. Make sure the API seeded the starter project.");
      }
      setProjects(projList);
      const savedId = localStorage.getItem("ms_web2_project");
      const active = projList.find((x) => x.id === savedId) ?? projList[0];
      setProject(active);
      latestProjectRef.current = active;
      setHistory({ past: [], future: [] });
      setElements(elList);
      setAssets(assetList);
      setJobs(jobList);
      setHealth(healthRes);
      refreshAiConfig();
    } catch (e) {
      setBootError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [refreshAiConfig]);

  useEffect(() => {
    reloadAll();
  }, [reloadAll]);

  // Poll render jobs when any job is active
  useEffect(() => {
    const hasActive = jobs.some((j) => j.status === "queued" || j.status === "running");
    if (!hasActive) return;
    const id = window.setInterval(() => {
      refreshJobs();
    }, 1800);
    return () => clearInterval(id);
  }, [jobs, refreshJobs]);

  // Playback loop
  const totalDuration = useMemo(() => (project ? Math.max(0.1, lengthOf(project)) : 1), [project]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          if (loop) return next % totalDuration;
          setPlaying(false);
          return totalDuration;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, totalDuration, loop]);

  // Active scene index from playhead
  const sceneIndex = useMemo(() => {
    if (!project || !project.scenes.length) return 0;
    for (let i = project.scenes.length - 1; i >= 0; i--) {
      if (startOf(project, i) <= time + 0.0001) return i;
    }
    return 0;
  }, [project, time]);

  const activeScene = useMemo(() => {
    if (!project || !project.scenes.length) return newScene("Scene 1", 5);
    return project.scenes[sceneIndex] ?? project.scenes[0];
  }, [project, sceneIndex]);

  const activeLayer = useMemo(
    () => activeScene.layers.find((l) => l.id === selectedLayerId),
    [activeScene, selectedLayerId],
  );

  // Save helpers
  const persistProject = useCallback(async (doc: Project) => {
    setSaveState("saving");
    setSaveError("");
    try {
      const saved = await api.saveProject(doc);
      setProjects((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
      if (latestProjectRef.current === doc) {
        setSaveState("saved");
      }
    } catch (e) {
      setSaveState("error");
      setSaveError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const scheduleSave = useCallback(
    (doc: Project) => {
      setSaveState("dirty");
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        persistProject(doc);
      }, 900);
    },
    [persistProject],
  );

  const saveNow = useCallback(async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (latestProjectRef.current) {
      await persistProject(latestProjectRef.current);
    }
  }, [persistProject]);

  const mutateProject = useCallback(
    (updater: (draft: Project) => Project, options?: { skipHistory?: boolean }) => {
      setProject((prev) => {
        if (!prev) return prev;
        const next = updater(cloneDeep(prev));
        latestProjectRef.current = next;
        if (!options?.skipHistory) {
          setHistory((h) => ({
            past: [...h.past.slice(-39), prev],
            future: [],
          }));
        }
        setProjects((list) => list.map((x) => (x.id === next.id ? next : x)));
        scheduleSave(next);
        return next;
      });
    },
    [scheduleSave],
  );

  const patchProject = useCallback(
    (patch: Partial<Project>) => mutateProject((d) => ({ ...d, ...patch })),
    [mutateProject],
  );

  const patchScene = useCallback(
    (patch: Partial<Scene>, sceneId?: string) => {
      mutateProject((d) => {
        const targetId = sceneId ?? activeScene.id;
        return {
          ...d,
          scenes: d.scenes.map((s) => (s.id === targetId ? { ...s, ...patch } : s)),
        };
      });
    },
    [mutateProject, activeScene.id],
  );

  const patchLayer = useCallback(
    (patch: Partial<Layer>, layerId?: string) => {
      const targetId = layerId ?? selectedLayerId;
      if (!targetId) return;
      mutateProject((d) => ({
        ...d,
        scenes: d.scenes.map((s) =>
          s.id === activeScene.id
            ? { ...s, layers: s.layers.map((l) => (l.id === targetId ? { ...l, ...patch } : l)) }
            : s,
        ),
      }));
    },
    [mutateProject, activeScene.id, selectedLayerId],
  );

  const addLayer = useCallback(
    (l: Layer) => {
      mutateProject((d) => ({
        ...d,
        scenes: d.scenes.map((s) =>
          s.id === activeScene.id ? { ...s, layers: [...s.layers, l] } : s,
        ),
      }));
      setSelectedLayerId(l.id);
    },
    [mutateProject, activeScene.id],
  );

  const removeLayer = useCallback(
    (layerId?: string) => {
      const target = layerId ?? selectedLayerId;
      if (!target) return;
      mutateProject((d) => ({
        ...d,
        scenes: d.scenes.map((s) =>
          s.id === activeScene.id ? { ...s, layers: s.layers.filter((l) => l.id !== target) } : s,
        ),
      }));
      if (target === selectedLayerId) setSelectedLayerId("");
    },
    [mutateProject, activeScene.id, selectedLayerId],
  );

  const addScene = useCallback(
    (sceneToInsert?: Scene, atIndex?: number) => {
      const fresh = sceneToInsert ? cloneDeep(sceneToInsert) : newScene(`Scene ${(project?.scenes.length ?? 0) + 1}`, 5);
      if (!fresh.id || project?.scenes.some((s) => s.id === fresh.id)) {
        fresh.id = uid();
      }
      mutateProject((d) => {
        const next = [...d.scenes];
        const pos = atIndex === undefined ? next.length : Math.max(0, Math.min(next.length, atIndex));
        next.splice(pos, 0, fresh);
        return { ...d, scenes: next };
      });
      setTimeout(() => {
        if (latestProjectRef.current) {
          const idx = latestProjectRef.current.scenes.findIndex((s) => s.id === fresh.id);
          if (idx >= 0) setTime(startOf(latestProjectRef.current, idx));
        }
      }, 0);
    },
    [mutateProject, project?.scenes],
  );

  const deleteScene = useCallback(
    (sceneId: string) => {
      if (!project || project.scenes.length <= 1) {
        emitToast("A project needs at least one scene.", "error");
        return;
      }
      mutateProject((d) => ({
        ...d,
        scenes: d.scenes.filter((s) => s.id !== sceneId),
        audio: d.audio.map((c) => (c.scene === sceneId ? { ...c, scene: "" } : c)),
      }));
      setTime((t) => Math.max(0, Math.min(t, Math.max(0, totalDuration - 1))));
    },
    [mutateProject, project, totalDuration],
  );

  const duplicateScene = useCallback(
    (sceneId: string) => {
      if (!project) return;
      const idx = project.scenes.findIndex((s) => s.id === sceneId);
      if (idx < 0) return;
      const copy = cloneDeep(project.scenes[idx]);
      copy.id = uid();
      copy.name = `${copy.name} copy`;
      copy.layers = copy.layers.map((l) => ({ ...l, id: uid() }));
      copy.dialogue = (copy.dialogue || []).map((dl) => ({ ...dl, id: uid() }));
      addScene(copy, idx + 1);
    },
    [project, addScene],
  );

  const reorderScenes = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex) return;
      mutateProject((d) => {
        const list = [...d.scenes];
        if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) return d;
        const [moved] = list.splice(fromIndex, 1);
        list.splice(toIndex, 0, moved);
        return { ...d, scenes: list };
      });
    },
    [mutateProject],
  );

  const insertElementIntoProject = useCallback(
    (el: LibraryElement, options?: { asNewScene?: boolean }) => {
      if (!project) return;
      switch (el.kind) {
        case "character": {
          const charLayer: Layer = {
            ...newLayer("character", el.data?.src || "", el.name),
            origin: el.id,
            code: el.code || undefined,
            size: el.data?.size || 45,
          };
          mutateProject((d) => {
            const existsInChars = d.characters.some((c) => c.origin === el.id || c.name === el.name);
            const nextChars = existsInChars ? d.characters : [...d.characters, cloneDeep(charLayer)];
            return {
              ...d,
              characters: nextChars,
              scenes: d.scenes.map((s) =>
                s.id === activeScene.id ? { ...s, layers: [...s.layers, charLayer] } : s,
              ),
            };
          });
          setSelectedLayerId(charLayer.id);
          emitToast(`Inserted character "${el.name}" into ${activeScene.name}`, "success");
          break;
        }
        case "style": {
          const styleId = el.id;
          const colors = Array.isArray(el.data?.colors) && el.data.colors.length
            ? el.data.colors
            : ["#11101d", "#8b5cf6", "#22d3ee"];
          const st: Style = {
            id: styleId,
            name: el.name,
            description: el.description || "",
            background: el.data?.background || colors[0] || "#11101d",
            colors,
            font: el.data?.font || "Georgia",
            guidance: el.data?.guidance || "",
            source: el.source || `library:${el.id}`,
            code: el.code || undefined,
          };
          mutateProject((d) => {
            const has = d.styles.some((x) => x.id === st.id);
            const nextStyles = has ? d.styles.map((x) => (x.id === st.id ? st : x)) : [...d.styles, st];
            return {
              ...d,
              styles: nextStyles,
              scenes: d.scenes.map((s) =>
                s.id === activeScene.id
                  ? { ...s, style: st.id, background: st.background }
                  : s,
              ),
            };
          });
          emitToast(`Applied style "${el.name}" to ${activeScene.name}`, "success");
          break;
        }
        case "palette": {
          const colors: string[] = Array.isArray(el.data?.colors) && el.data.colors.length
            ? el.data.colors
            : ["#0f172a", "#38bdf8", "#818cf8", "#f472b6"];
          const st: Style = {
            id: `pal_${el.id}`.slice(0, 64),
            name: `${el.name} palette`,
            description: el.description || "Color palette from library",
            background: colors[0],
            colors,
            font: "Georgia",
            guidance: `Use palette: ${colors.join(", ")}`,
            source: `palette:${el.id}`,
            code: el.code || undefined,
          };
          mutateProject((d) => {
            const has = d.styles.some((x) => x.id === st.id);
            return {
              ...d,
              styles: has ? d.styles.map((x) => (x.id === st.id ? st : x)) : [...d.styles, st],
              scenes: d.scenes.map((s) =>
                s.id === activeScene.id ? { ...s, style: st.id, background: colors[0] } : s,
              ),
            };
          });
          emitToast(`Applied palette "${el.name}" to ${activeScene.name}`, "success");
          break;
        }
        case "animation": {
          const pr: Preset = {
            id: el.id,
            name: el.name,
            kind: "motion",
            action: el.data?.action || "Drift",
            duration: Number(el.data?.duration) || 2,
            delay: Number(el.data?.delay) || 0,
            easing: el.data?.easing || "ease-out",
            intensity: Number(el.data?.intensity) || 1,
            loop: Boolean(el.data?.loop ?? true),
            frames: Array.isArray(el.data?.frames) ? el.data.frames : [],
            code: el.code || undefined,
          };
          mutateProject((d) => {
            const has = d.presets.some((x) => x.id === pr.id);
            const nextPresets = has ? d.presets.map((x) => (x.id === pr.id ? pr : x)) : [...d.presets, pr];
            const targetLayer = selectedLayerId;
            return {
              ...d,
              presets: nextPresets,
              scenes: targetLayer
                ? d.scenes.map((s) =>
                    s.id === activeScene.id
                      ? { ...s, layers: s.layers.map((l) => (l.id === targetLayer ? { ...l, motion: pr.id } : l)) }
                      : s,
                  )
                : d.scenes,
            };
          });
          emitToast(
            selectedLayerId
              ? `Added animation "${el.name}" & applied to layer`
              : `Added animation "${el.name}" to project`,
            "success",
          );
          break;
        }
        case "effect": {
          const pr: Preset = {
            id: el.id,
            name: el.name,
            kind: "effect",
            action: el.data?.action || "Glow",
            duration: Number(el.data?.duration) || 2,
            delay: Number(el.data?.delay) || 0,
            easing: el.data?.easing || "linear",
            intensity: Number(el.data?.intensity) || 1,
            loop: Boolean(el.data?.loop ?? true),
            frames: [],
            code: el.code || undefined,
          };
          mutateProject((d) => {
            const has = d.presets.some((x) => x.id === pr.id);
            const nextPresets = has ? d.presets.map((x) => (x.id === pr.id ? pr : x)) : [...d.presets, pr];
            const targetLayer = selectedLayerId;
            return {
              ...d,
              presets: nextPresets,
              scenes: targetLayer
                ? d.scenes.map((s) =>
                    s.id === activeScene.id
                      ? { ...s, layers: s.layers.map((l) => (l.id === targetLayer ? { ...l, effect: pr.id } : l)) }
                      : s,
                  )
                : d.scenes,
            };
          });
          emitToast(
            selectedLayerId
              ? `Added effect "${el.name}" & applied to layer`
              : `Added effect "${el.name}" to project`,
            "success",
          );
          break;
        }
        case "scene": {
          if (options?.asNewScene) {
            const sc: Scene = {
              ...newScene(el.name, Number(el.data?.duration) || 5),
              background: el.data?.background || "#11101d",
              code: el.code || undefined,
              prompt: el.prompt || "",
            };
            addScene(sc);
            emitToast(`Inserted scene "${el.name}"`, "success");
          } else {
            patchScene({ code: el.code || undefined, prompt: el.prompt || activeScene.prompt });
            emitToast(`Applied scene code "${el.name}" to ${activeScene.name}`, "success");
          }
          break;
        }
        case "sound": {
          const cue: Cue = {
            ...newCue(el.name, el.data?.kind || "music"),
            code: el.code || undefined,
            src: el.data?.src || "",
            duration: Number(el.data?.duration) || 8,
            scene: activeScene.id,
            prompt: el.prompt ? { notes: el.prompt } : {},
          };
          mutateProject((d) => ({ ...d, audio: [...d.audio, cue] }));
          emitToast(`Added sound cue "${el.name}" to timeline`, "success");
          break;
        }
        case "dialogue": {
          const lineText = el.description || el.data?.text || el.name;
          const dl = {
            id: uid(),
            speaker: el.data?.speaker || "Narrator",
            text: lineText,
            direction: el.data?.direction || "",
            start: 0,
            voice: el.data?.voice || "",
          };
          patchScene({ dialogue: [...(activeScene.dialogue || []), dl] });
          emitToast(`Added dialogue line to ${activeScene.name}`, "success");
          break;
        }
        case "snippet": {
          const lyr: Layer = {
            ...newLayer("character", "", el.name),
            code: el.code || undefined,
            size: 50,
          };
          addLayer(lyr);
          emitToast(`Inserted snippet layer "${el.name}"`, "success");
          break;
        }
      }
    },
    [project, activeScene, selectedLayerId, mutateProject, patchScene, addScene, addLayer],
  );

  const undo = useCallback(() => {
    setHistory((h) => {
      if (!h.past.length || !project) return h;
      const previous = h.past[h.past.length - 1];
      setProject(previous);
      latestProjectRef.current = previous;
      scheduleSave(previous);
      emitToast("Undid last change");
      return { past: h.past.slice(0, -1), future: [project, ...h.future.slice(0, 39)] };
    });
  }, [project, scheduleSave]);

  const redo = useCallback(() => {
    setHistory((h) => {
      if (!h.future.length || !project) return h;
      const next = h.future[0];
      setProject(next);
      latestProjectRef.current = next;
      scheduleSave(next);
      emitToast("Redid change");
      return { past: [...h.past, project], future: h.future.slice(1) };
    });
  }, [project, scheduleSave]);

  const switchProject = useCallback(
    (id: string) => {
      const target = projects.find((x) => x.id === id);
      if (!target) return;
      setProject(target);
      latestProjectRef.current = target;
      localStorage.setItem("ms_web2_project", target.id);
      setHistory({ past: [], future: [] });
      setSelectedLayerId("");
      setTime(0);
      setPlaying(false);
      setSaveState("saved");
      emitToast(`Opened "${target.name}"`, "success");
    },
    [projects],
  );

  const createProject = useCallback(async (newDoc: Project) => {
    const saved = await api.createProject(newDoc);
    setProjects((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)]);
    setProject(saved);
    latestProjectRef.current = saved;
    localStorage.setItem("ms_web2_project", saved.id);
    setHistory({ past: [], future: [] });
    setSelectedLayerId("");
    setTime(0);
    setPlaying(false);
    setSaveState("saved");
    emitToast(`Created project "${saved.name}"`, "success");
  }, []);

  const setSelectedElementId = useCallback((kind: string, id: string) => {
    setSelectedElementMap((prev) => ({ ...prev, [kind]: id }));
  }, []);

  const jumpToElement = useCallback((kind: ElementKind, id?: string) => {
    const tabMap: Record<ElementKind, WorkspaceTab> = {
      scene: "scenes",
      character: "characters",
      style: "styles",
      palette: "palettes",
      animation: "animations",
      effect: "effects",
      sound: "sounds",
      dialogue: "dialogue",
      snippet: "snippets",
    };
    if (id) setSelectedElementMap((prev) => ({ ...prev, [kind]: id }));
    setActiveTab(tabMap[kind] || "studio");
  }, []);

  const upsertElementLocal = useCallback((el: LibraryElement) => {
    setElements((prev) => {
      const idx = prev.findIndex((x) => x.id === el.id);
      if (idx < 0) return [el, ...prev];
      const next = [...prev];
      next[idx] = el;
      return next;
    });
  }, []);

  const removeElementLocal = useCallback((id: string) => {
    setElements((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const activeBackendChoice = useCallback(
    (stage?: string): BackendChoice => {
      if (!aiConfig) return { providerId: "", toolId: "", model: "" };
      const stDef = stage ? aiConfig.stages.find((s) => s.id === stage)?.default : null;
      const d = stDef || aiConfig.default;
      if (d && (d.providerId || d.toolId)) {
        return {
          providerId: d.providerId || "",
          toolId: d.toolId || "",
          model: d.model || "",
        };
      }
      const firstProvider = aiConfig.providers.find((p) => p.enabled);
      if (firstProvider) {
        const models = aiConfig.models[firstProvider.id] || [];
        const starred = models.find((m) => m.starred) || models[0];
        return { providerId: firstProvider.id, toolId: "", model: starred?.id || "" };
      }
      const firstTool = (aiConfig.tools || []).find((t) => t.enabled);
      if (firstTool) {
        const models = (aiConfig.toolModels || {})[firstTool.id] || [];
        const starred = models.find((m) => m.starred) || models[0];
        return { providerId: "", toolId: firstTool.id, model: starred?.id || "" };
      }
      return { providerId: "", toolId: "", model: "" };
    },
    [aiConfig],
  );

  const confirmAction = useCallback((message: string, onConfirm: () => void, confirmLabel = "Confirm") => {
    setConfirmState({ message, confirmLabel, onConfirm });
  }, []);

  const closeConfirm = useCallback(() => setConfirmState(null), []);

  const fallbackProject: Project = project ?? {
    version: 1,
    id: "loading",
    name: "Loading…",
    tags: [],
    archived: false,
    width: 1280,
    height: 720,
    fps: 30,
    mode: "code",
    styles: [],
    scenes: [newScene("Scene 1", 5)],
    presets: [],
    characters: [],
    templates: [],
    audio: [],
    speech: false,
    voice: "",
    captions: false,
    markers: [],
  };

  const value: StudioContextValue = {
    loading,
    bootError,
    reloadAll,
    activeTab,
    setActiveTab,
    selectedElementId,
    setSelectedElementId,
    jumpToElement,
    modal,
    setModal,
    theme,
    toggleTheme,
    projects,
    project: fallbackProject,
    switchProject,
    createProject,
    refreshProjects,
    sceneIndex,
    scene: activeScene,
    selectedLayerId,
    layer: activeLayer,
    selectLayer: setSelectedLayerId,
    time,
    seek: (t: number) => setTime(Math.max(0, Math.min(totalDuration, t))),
    playing,
    setPlaying,
    loop,
    setLoop,
    muted,
    setMuted,
    soloCueId,
    setSoloCueId,
    previewQuality,
    setPreviewQuality,
    mutateProject,
    patchProject,
    patchScene,
    patchLayer,
    addLayer,
    removeLayer,
    addScene,
    deleteScene,
    duplicateScene,
    reorderScenes,
    insertElementIntoProject,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    saveNow,
    saveState,
    saveError,
    elements,
    elementsLoading,
    refreshElements,
    upsertElementLocal,
    removeElementLocal,
    assets,
    refreshAssets,
    jobs,
    refreshJobs,
    health,
    aiConfig,
    externalTools,
    toolPresets,
    refreshAiConfig,
    activeBackendChoice,
    confirmAction,
    confirmState,
    closeConfirm,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}
