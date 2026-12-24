/** External coding-agent tool client (Phase 5, studio-prompt.md section 13).
 *
 * Tools run locally (claude code, codex, opencode, gemini, antigravity, or a
 * custom command). One fetch wrapper with a long timeout: tool runs can take
 * minutes. Paths are local executables — returned unmasked, unlike keys.
 */
export type ToolKind = "claude" | "codex" | "opencode" | "gemini" | "antigravity" | "custom";
export type ToolPreset = {
  label: string;
  exe: string;
  baseArgs: string[];
  promptVia: string;
  modelFlag: string;
  listModels: boolean;
};
export type LastTestResult = {
  ok: boolean;
  message: string;
  model: string;
  latencyMs?: number | null;
  at?: string;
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
  lastTest?: LastTestResult | null;
};
export type DetectedTool = {
  kind: ToolKind;
  label: string;
  installed: boolean;
  path: string;
  version: string;
  listModels: boolean;
  authDetected: boolean;
  authNote: string;
  configured: boolean;
  toolId: string;
  toolName: string;
  modelCount: number;
  needsRepair: boolean;
  lastTest?: LastTestResult | null;
};
export type AutoSetupResult = {
  configured: { id: string; kind: string; name: string; path: string }[];
  updated: { id: string; kind: string; name: string; path: string }[];
  modelsFetched: Record<string, number>;
  errors: Record<string, string>;
  tools: ExternalTool[];
  detected: DetectedTool[];
};
export type ToolStatus = { tools: number; toolsEnabled: number };

export const errText = (e: unknown) =>
  String((e as { message?: string })?.message || e);

async function call<T>(path: string, body?: unknown, method?: string, timeoutMs = 900000): Promise<T> {
  const r = await fetch("/api/tools/" + path, {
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

export const tools = {
  detect: () =>
    call<{ detected: DetectedTool[]; kinds: Record<ToolKind, ToolPreset> }>("detect", undefined, "GET", 30000),
  autoSetup: (opts?: { kinds?: string[]; refreshModels?: boolean }) =>
    call<AutoSetupResult>("auto-setup", opts ?? {}, "POST", 180000),

  list: () => call<{ tools: ExternalTool[]; kinds: Record<ToolKind, ToolPreset> }>("list"),
  add: (t: {
    name: string; kind: ToolKind; path: string; args?: string;
    template?: string; modelFlag?: string; timeoutSec?: number; notes?: string;
  }) => call<ExternalTool>("list", t),
  update: (id: string, patch: Record<string, unknown>) =>
    call<ExternalTool>(`list/${id}`, patch, "PUT"),
  remove: (id: string) => call<{ deleted: string }>(`list/${id}`, undefined, "DELETE"),
  test: (id: string, model = "") =>
    call<{ ok: boolean; message: string; model: string; latencyMs?: number }>(
      `list/${id}/test`,
      model ? { model } : {},
      "POST",
      240000,
    ),

  models: (id: string, q = "", opts?: { provider?: string; starredOnly?: boolean }) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (opts?.provider) params.set("provider", opts.provider);
    if (opts?.starredOnly) params.set("starred_only", "true");
    const qs = params.toString();
    return call<ToolModelInfo[]>(`list/${id}/models${qs ? "?" + qs : ""}`);
  },
  refreshModels: (id: string) =>
    call<{ fetched: number; models: ToolModelInfo[] }>(`list/${id}/models/refresh`, {}, "POST", 180000),
  addModel: (id: string, modelId: string) =>
    call<ToolModelInfo>(`list/${id}/models`, { id: modelId }),
  deleteModel: (id: string, modelId: string) =>
    call<{ deleted: string }>(`list/${id}/models/${encodeURIComponent(modelId)}`, undefined, "DELETE"),
  starModel: (id: string, modelId: string) =>
    call<ToolModelInfo>(`list/${id}/models/star`, { id: modelId }),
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

export const TOOL_KIND_LABELS: Record<ToolKind, string> = {
  claude: "Claude Code",
  codex: "Codex CLI",
  opencode: "OpenCode",
  gemini: "Gemini CLI",
  antigravity: "Antigravity (agy)",
  custom: "Custom command",
};
