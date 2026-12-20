import type {
  AiConfig,
  Asset,
  BackendChoice,
  Cue,
  ElementKind,
  ElementVersion,
  ExternalTool,
  FrameRow,
  GenerateResult,
  HealthInfo,
  Job,
  KindPreset,
  LibraryElement,
  ModelInfo,
  Project,
  Provider,
  ProviderKind,
  Revision,
  StageDefault,
  StageInfo,
  ToolKind,
  ToolModelInfo,
  ToolPreset,
} from "../types";

async function req<T>(
  path: string,
  options?: {
    method?: string;
    body?: unknown;
    timeoutMs?: number;
  },
): Promise<T> {
  const body = options?.body;
  const isForm = body instanceof FormData;
  const method = options?.method ?? (body === undefined ? "GET" : "POST");
  const res = await fetch(path, {
    method,
    headers: isForm || body === undefined ? undefined : { "Content-Type": "application/json" },
    body: isForm ? (body as FormData) : body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(options?.timeoutMs ?? 60000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const d = data?.detail;
    const msg = Array.isArray(d)
      ? d.map((x) => (typeof x === "string" ? x : `${x.loc?.join(".") ?? ""} ${x.msg ?? ""}`)).join(" · ")
      : typeof d === "string"
        ? d
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  // System & schema
  health: () => req<HealthInfo>("/api/health"),
  schema: () => req<Record<string, unknown>>("/api/schema"),
  validate: (project: Project) => req<{ warnings: string[] }>("/api/validate", { body: project }),
  exampleCode: () => req<Project>("/api/example-code"),

  // Projects
  listProjects: () => req<Project[]>("/api/projects"),
  getProject: (id: string) => req<Project>(`/api/projects/${encodeURIComponent(id)}`),
  createProject: (project: Project) => req<Project>("/api/projects", { body: project }),
  saveProject: (project: Project) =>
    req<Project>(`/api/projects/${encodeURIComponent(project.id)}`, { method: "PUT", body: project }),
  listVersions: (id: string) => req<Revision[]>(`/api/projects/${encodeURIComponent(id)}/versions`),
  createVersion: (id: string, name: string) =>
    req<Revision>(`/api/projects/${encodeURIComponent(id)}/versions`, { body: { name } }),
  exportBundleUrl: (id: string) => `/api/projects/${encodeURIComponent(id)}/bundle`,
  importBundle: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return req<Project>("/api/bundle", { body: form, timeoutMs: 120000 });
  },
  legacyProjects: () => req<Project[]>("/api/legacy"),

  // Assets / Media
  listAssets: () => req<Asset[]>("/api/assets"),
  uploadAsset: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return req<Asset>("/api/assets", { body: form, timeoutMs: 120000 });
  },
  updateAsset: (asset: Asset) => req<Asset>("/api/assets", { method: "PUT", body: asset }),

  // Library Elements
  listElements: (kind?: ElementKind | string) =>
    req<LibraryElement[]>(kind ? `/api/elements?kind=${encodeURIComponent(kind)}` : "/api/elements"),
  getElement: (id: string) =>
    req<{ element: LibraryElement; versions: ElementVersion[] }>(`/api/elements/${encodeURIComponent(id)}`),
  createElement: (payload: Partial<LibraryElement> & { kind: ElementKind; name: string }) =>
    req<LibraryElement>("/api/elements", { body: payload }),
  updateElement: (id: string, patch: Record<string, unknown>) =>
    req<LibraryElement>(`/api/elements/${encodeURIComponent(id)}`, { method: "PUT", body: patch }),
  deleteElement: (id: string) =>
    req<{ deleted: string }>(`/api/elements/${encodeURIComponent(id)}`, { method: "DELETE" }),
  elementVersions: (id: string) =>
    req<ElementVersion[]>(`/api/elements/${encodeURIComponent(id)}/versions`),
  saveElementVersion: (id: string, name: string) =>
    req<ElementVersion>(`/api/elements/${encodeURIComponent(id)}/versions`, { body: { name } }),
  restoreElementVersion: (id: string, vid: string) =>
    req<LibraryElement>(`/api/elements/${encodeURIComponent(id)}/versions/${encodeURIComponent(vid)}/restore`, {
      body: {},
    }),
  elementReference: (kind: string) =>
    req<{ kind: string; prompt: string; code: string; source?: string }>(
      `/api/elements/reference/${encodeURIComponent(kind)}`,
    ),
  elementPreview: (code: string, kind: string, duration = 6, times = [0, 1, 2, 3, 4, 5], scene?: Record<string, unknown>) =>
    req<{ rows: FrameRow[]; times: number[] }>("/api/elements/preview", {
      body: { code, kind, duration, times, scene: scene ?? {} },
    }),

  // Code frames & audio score
  frames: (project: Project, scene: string, times: number[]) =>
    req<FrameRow[]>("/api/frames", { body: { project, scene, times } }),
  scoreBlob: async (cue: Cue): Promise<Blob> => {
    const res = await fetch("/api/score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cue),
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      throw new Error(err?.detail ?? `Score synthesis failed (${res.status})`);
    }
    return res.blob();
  },

  // Prompts
  promptLegacy: (payload: { project: Project; scope: Record<string, unknown>; instructions: string; context: Record<string, boolean> }) =>
    req<{ prompt: string }>("/api/prompt", { body: payload }),
  promptElement: (payload: {
    kind: string;
    action?: string;
    instructions?: string;
    elementId?: string;
    data?: Record<string, unknown>;
    code?: string;
    context?: Record<string, unknown>;
  }) => req<{ prompt: string }>("/api/prompts/element", { body: payload }),
  promptScene: (project: Project, scene: string, instructions = "") =>
    req<{ prompt: string }>("/api/prompts/scene", { body: { project, scene, instructions } }),
  promptMaster: (project: Project, instructions = "") =>
    req<{ prompt: string }>("/api/prompts/master", { body: { project, instructions } }),
  promptDialogue: (project: Project, scene: string, instructions = "") =>
    req<{ prompt: string }>("/api/prompts/dialogue", { body: { project, scene, instructions } }),

  // Palette Generator
  generatePalette: (mode: "mood" | "style", text = "", style?: Record<string, unknown>, seed?: number) =>
    req<{ colors: string[]; harmony: string; description: string }>("/api/palettes/generate", {
      body: { mode, text, style: style ?? {}, seed: seed ?? null },
    }),
  paletteFromImage: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return req<{ colors: string[]; harmony: string; description: string }>("/api/palettes/from-image", {
      body: form,
    });
  },

  // Render Jobs
  listJobs: () => req<Job[]>("/api/jobs"),
  queueJob: (project: Project, scene = "") => req<Job>("/api/jobs", { body: { project, scene } }),
  cancelJob: (id: string) => req<Job>(`/api/jobs/${encodeURIComponent(id)}/cancel`, { body: {} }),
  jobFileUrl: (id: string, filename: string) => `/api/jobs/${encodeURIComponent(id)}/files/${encodeURIComponent(filename)}`,

  // AI Providers & Generation (Phase 3)
  aiConfig: () => req<AiConfig>("/api/ai/config"),
  aiStatus: () => req<AiConfig["status"]>("/api/ai/status"),
  aiStages: () => req<StageInfo[]>("/api/ai/stages"),
  aiListProviders: () => req<{ providers: Provider[]; kinds: Record<ProviderKind, KindPreset> }>("/api/ai/providers"),
  aiAddProvider: (p: { name: string; kind: ProviderKind; baseUrl: string; apiKey: string; notes?: string }) =>
    req<Provider>("/api/ai/providers", { body: p }),
  aiUpdateProvider: (id: string, patch: Record<string, unknown>) =>
    req<Provider>(`/api/ai/providers/${encodeURIComponent(id)}`, { method: "PUT", body: patch }),
  aiDeleteProvider: (id: string) =>
    req<{ deleted: string }>(`/api/ai/providers/${encodeURIComponent(id)}`, { method: "DELETE" }),
  aiTestProvider: (id: string) =>
    req<{ ok: boolean; message: string; model: string; latencyMs?: number }>(`/api/ai/providers/${encodeURIComponent(id)}/test`, {
      body: {},
      timeoutMs: 90000,
    }),
  aiModels: (id: string, q = "") =>
    req<ModelInfo[]>(`/api/ai/providers/${encodeURIComponent(id)}/models?q=${encodeURIComponent(q)}`),
  aiRefreshModels: (id: string) =>
    req<{ fetched: number; models: ModelInfo[] }>(`/api/ai/providers/${encodeURIComponent(id)}/models/refresh`, {
      body: {},
      timeoutMs: 90000,
    }),
  aiAddModel: (id: string, modelId: string) =>
    req<ModelInfo>(`/api/ai/providers/${encodeURIComponent(id)}/models`, { body: { id: modelId } }),
  aiDeleteModel: (id: string, modelId: string) =>
    req<{ deleted: string }>(`/api/ai/providers/${encodeURIComponent(id)}/models/${encodeURIComponent(modelId)}`, {
      method: "DELETE",
    }),
  aiStarModel: (id: string, modelId: string) =>
    req<ModelInfo>(`/api/ai/providers/${encodeURIComponent(id)}/models/${encodeURIComponent(modelId)}/star`, {
      body: {},
    }),
  aiSetStageDefault: (stage: string, d: Partial<BackendChoice> & { backend?: string }) =>
    req<StageDefault>(`/api/ai/stages/${encodeURIComponent(stage)}`, { method: "PUT", body: d }),
  aiSetGlobalDefault: (d: Partial<BackendChoice> & { backend?: string }) =>
    req<{ default: StageDefault | null }>("/api/ai/default", { method: "PUT", body: d }),
  aiGenerate: (payload: {
    stage: string;
    prompt: string;
    instructions?: string;
    backend?: string;
    providerId?: string;
    toolId?: string;
    model?: string;
    maxTokens?: number;
    context?: Record<string, unknown>;
  }) => req<GenerateResult>("/api/ai/generate", { body: payload, timeoutMs: 900000 }),
  aiGenerateDialogue: (payload: {
    project: Project;
    sceneId: string;
    instructions?: string;
    backend?: string;
    providerId?: string;
    toolId?: string;
    model?: string;
  }) => req<GenerateResult>("/api/ai/dialogue", { body: payload, timeoutMs: 900000 }),

  // External CLI Tools (Phase 5: Codex, Antigravity, OpenCode, Claude Code, Gemini, Custom)
  toolsList: () => req<{ tools: ExternalTool[]; kinds: Record<ToolKind, ToolPreset> }>("/api/tools/list"),
  toolsAdd: (t: {
    name: string;
    kind: ToolKind;
    path: string;
    args?: string;
    template?: string;
    modelFlag?: string;
    timeoutSec?: number;
    notes?: string;
  }) => req<ExternalTool>("/api/tools/list", { body: t }),
  toolsUpdate: (id: string, patch: Record<string, unknown>) =>
    req<ExternalTool>(`/api/tools/list/${encodeURIComponent(id)}`, { method: "PUT", body: patch }),
  toolsDelete: (id: string) =>
    req<{ deleted: string }>(`/api/tools/list/${encodeURIComponent(id)}`, { method: "DELETE" }),
  toolsTest: (id: string) =>
    req<{ ok: boolean; message: string; model: string; latencyMs?: number }>(`/api/tools/list/${encodeURIComponent(id)}/test`, {
      body: {},
      timeoutMs: 180000,
    }),
  toolsModels: (id: string, q = "") =>
    req<ToolModelInfo[]>(`/api/tools/list/${encodeURIComponent(id)}/models?q=${encodeURIComponent(q)}`),
  toolsRefreshModels: (id: string) =>
    req<{ fetched: number; models: ToolModelInfo[] }>(`/api/tools/list/${encodeURIComponent(id)}/models/refresh`, {
      body: {},
      timeoutMs: 120000,
    }),
  toolsAddModel: (id: string, modelId: string) =>
    req<ToolModelInfo>(`/api/tools/list/${encodeURIComponent(id)}/models`, { body: { id: modelId } }),
  toolsDeleteModel: (id: string, modelId: string) =>
    req<{ deleted: string }>(`/api/tools/list/${encodeURIComponent(id)}/models/${encodeURIComponent(modelId)}`, {
      method: "DELETE",
    }),
  toolsStarModel: (id: string, modelId: string) =>
    req<ToolModelInfo>(`/api/tools/list/${encodeURIComponent(id)}/models/star`, { body: { id: modelId } }),
  toolsStatus: () => req<{ tools: number; toolsEnabled: number }>("/api/tools/status"),
};
