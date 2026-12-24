/** AI provider integration client (Phase 3, studio-prompt.md section 11).
 *
 * Uses its own fetch wrapper: generation requests can run for minutes, well
 * past the generic 60 s helper timeout. Keys are only ever *sent* here — the
 * API returns masked keys only.
 */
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
  apiKey: string; // masked, e.g. "••••ab12"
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
export type StageInfo = {
  id: string;
  label: string;
  kinds: string[];
  default: StageDefault | null;
};
export type StageDefault = {
  backend: string;
  providerId: string;
  toolId: string;
  model: string;
};
export type BackendChoice = { providerId: string; toolId: string; model: string };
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
export type DialogueLineSuggestion = {
  speaker: string;
  text: string;
  direction: string;
  start: number;
};

export type AiConfig = {
  providers: Provider[];
  kinds: Record<ProviderKind, KindPreset>;
  models: Record<string, ModelInfo[]>;
  stages: StageInfo[];
  default: StageDefault | null;
  status: { providers: number; enabled: number; stages: number; anyDefault: boolean };
  // Phase 5: external tools on the same config surface (REQ EXT-1..4)
  tools?: ToolSummary[];
  toolKinds?: Record<string, { label: string; exe: string; modelFlag: string }>;
  toolModels?: Record<string, ToolModelInfo[]>;
  toolsStatus?: { tools: number; toolsEnabled: number };
};
export type ToolSummary = {
  id: string;
  name: string;
  kind: string;
  path: string;
  enabled: boolean;
  notes: string;
  models: number;
  lastTest?: { ok: boolean; message: string; model: string; latencyMs?: number | null; at?: string } | null;
};
export type ToolModelInfo = {
  id: string;
  starred: boolean;
  source: "fetched" | "manual";
  added: string;
  label?: string;
  provider?: string;
  description?: string;
  hidden?: boolean;
};

export const errText = (e: unknown) =>
  String((e as { message?: string })?.message || e);

async function call<T>(path: string, body?: unknown, method?: string, timeoutMs = 120000): Promise<T> {
  const r = await fetch("/api/ai/" + path, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const result = await r.json().catch(() => null);
  if (!r.ok) {
    const d = result?.detail;
    throw Error(typeof d === "string" ? d : "Request failed (" + r.status + ")");
  }
  return result as T;
}

export const ai = {
  config: () => call<AiConfig>("config"),
  status: () => call<AiConfig["status"]>("status"),
  stages: () => call<StageInfo[]>("stages"),

  listProviders: () => call<{ providers: Provider[]; kinds: Record<ProviderKind, KindPreset> }>("providers"),
  addProvider: (p: { name: string; kind: ProviderKind; baseUrl: string; apiKey: string; notes?: string }) =>
    call<Provider>("providers", p),
  updateProvider: (id: string, patch: Record<string, unknown>) =>
    call<Provider>(`providers/${id}`, patch, "PUT"),
  deleteProvider: (id: string) => call<{ deleted: string }>(`providers/${id}`, undefined, "DELETE"),
  testProvider: (id: string) =>
    call<{ ok: boolean; message: string; model: string; latencyMs?: number }>(`providers/${id}/test`),

  models: (id: string, q = "") => call<ModelInfo[]>(`providers/${id}/models?q=${encodeURIComponent(q)}`),
  refreshModels: (id: string) =>
    call<{ fetched: number; models: ModelInfo[] }>(`providers/${id}/models/refresh`),
  addModel: (id: string, modelId: string) => call<ModelInfo>(`providers/${id}/models`, { id: modelId }),
  deleteModel: (id: string, modelId: string) =>
    call<{ deleted: string }>(`providers/${id}/models/${encodeURIComponent(modelId)}`, undefined, "DELETE"),
  starModel: (id: string, modelId: string) =>
    call<ModelInfo>(`providers/${id}/models/star`, { id: modelId }, "POST"),

  setStageDefault: (stage: string, d: Partial<BackendChoice> & { backend?: string }) =>
    call<StageDefault>(`stages/${stage}`, d, "PUT"),
  setGlobalDefault: (d: Partial<BackendChoice> & { backend?: string }) =>
    call<{ default: StageDefault | null }>("default", d, "PUT"),

  generate: (r: {
    stage: string;
    prompt: string;
    instructions?: string;
    backend?: string;
    providerId?: string;
    toolId?: string;
    model?: string;
    maxTokens?: number;
    context?: Record<string, unknown>;
  }) => call<GenerateResult>("generate", r, "POST", 900000),

  generateDialogue: (r: {
    project: unknown;
    sceneId: string;
    instructions?: string;
    backend?: string;
    providerId?: string;
    toolId?: string;
    model?: string;
  }) => call<GenerateResult>("dialogue", r, "POST", 900000),
};

/** Map a library element kind to its generation stage. */
export function stageForKind(kind: string): string {
  const map: Record<string, string> = {
    style: "style", palette: "palette", character: "character",
    scene: "scene", animation: "animation", effect: "effect",
    sound: "sound", dialogue: "dialogue", snippet: "scene",
  };
  return map[kind] || "scene";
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
