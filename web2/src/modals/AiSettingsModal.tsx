import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Plus,
  RefreshCw,
  Sliders,
  Star,
  Terminal,
  Trash2,
} from "lucide-react";
import type { ProviderKind, ToolKind } from "../types";
import { useStudio } from "../store/studioStore";
import { api } from "../lib/api";
import { emitToast, STAGE_LABELS, TOOL_KIND_LABELS } from "../lib/utils";
import { Badge, Button, Input, Modal, SelectField, Spinner } from "../components/ui";

type Tab = "tools" | "providers" | "stages";

export function AiSettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { aiConfig, externalTools, toolPresets, refreshAiConfig } = useStudio();
  const [tab, setTab] = useState<Tab>("tools");

  // External CLI tool form
  const [toolName, setToolName] = useState("");
  const [toolKind, setToolKind] = useState<ToolKind>("codex");
  const [toolPath, setToolPath] = useState("");
  const [toolArgs, setToolArgs] = useState("");
  const [toolModelInput, setToolModelInput] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");

  // API Provider form
  const [provName, setProvName] = useState("");
  const [provKind, setProvKind] = useState<ProviderKind>("openai");
  const [provUrl, setProvUrl] = useState("https://api.openai.com/v1");
  const [provKey, setProvKey] = useState("");
  const [provModelInput, setProvModelInput] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) refreshAiConfig();
  }, [open, refreshAiConfig]);

  useEffect(() => {
    const preset = toolPresets[toolKind];
    if (preset && !toolPath) setToolPath(preset.exe);
    if (!toolName) setToolName(TOOL_KIND_LABELS[toolKind] || toolKind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolKind]);

  useEffect(() => {
    const p = aiConfig?.kinds?.[provKind];
    if (p) setProvUrl(p.baseUrl);
  }, [provKind, aiConfig?.kinds]);

  const addTool = async () => {
    if (!toolName.trim() || !toolPath.trim()) {
      emitToast("Enter a name and executable path for the CLI tool.", "error");
      return;
    }
    setBusyId("add-tool");
    try {
      await api.toolsAdd({
        name: toolName.trim(),
        kind: toolKind,
        path: toolPath.trim(),
        args: toolArgs.trim() || undefined,
      });
      setToolName("");
      setToolArgs("");
      await refreshAiConfig();
      emitToast("Added external CLI tool", "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusyId("");
    }
  };

  const testTool = async (id: string) => {
    setBusyId(id);
    try {
      const res = await api.toolsTest(id);
      emitToast(res.ok ? `OK (${res.latencyMs ?? 0}ms): ${res.message}` : res.message, res.ok ? "success" : "error");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusyId("");
    }
  };

  const refreshToolModels = async (id: string) => {
    setBusyId(`ref-${id}`);
    try {
      const res = await api.toolsRefreshModels(id);
      await refreshAiConfig();
      emitToast(`Fetched ${res.fetched} models`, "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusyId("");
    }
  };

  const addProvider = async () => {
    if (!provName.trim() || !provUrl.trim()) {
      emitToast("Enter provider name and base URL.", "error");
      return;
    }
    setBusyId("add-prov");
    try {
      await api.aiAddProvider({
        name: provName.trim(),
        kind: provKind,
        baseUrl: provUrl.trim(),
        apiKey: provKey.trim(),
      });
      setProvName("");
      setProvKey("");
      await refreshAiConfig();
      emitToast("Added LLM API provider", "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusyId("");
    }
  };

  const testProvider = async (id: string) => {
    setBusyId(id);
    try {
      const res = await api.aiTestProvider(id);
      emitToast(res.ok ? `Connected (${res.latencyMs ?? 0}ms)` : res.message, res.ok ? "success" : "error");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusyId("");
    }
  };

  const refreshProvModels = async (id: string) => {
    setBusyId(`ref-${id}`);
    try {
      const res = await api.aiRefreshModels(id);
      await refreshAiConfig();
      emitToast(`Fetched ${res.fetched} models`, "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusyId("");
    }
  };

  const setStageBackend = async (stage: string, encoded: string) => {
    if (!encoded) {
      await api.aiSetStageDefault(stage, { backend: "", providerId: "", toolId: "", model: "" });
    } else {
      const [kind, id] = encoded.split(":");
      if (kind === "tool") {
        const first = ((aiConfig?.toolModels ?? {})[id] ?? [])[0]?.id || "";
        await api.aiSetStageDefault(stage, { backend: "tool", toolId: id, providerId: "", model: first });
      } else {
        const first = (aiConfig?.models?.[id] ?? [])[0]?.id || "";
        await api.aiSetStageDefault(stage, { backend: "provider", providerId: id, toolId: "", model: first });
      }
    }
    await refreshAiConfig();
    emitToast(`Updated default for ${STAGE_LABELS[stage] || stage}`, "success");
  };

  const backendOptions: [string, string][] = [
    ["", "— Global / Auto —"],
    ...externalTools.map((t): [string, string] => [`tool:${t.id}`, `CLI · ${t.name}`]),
    ...(aiConfig?.providers ?? []).map((p): [string, string] => [`provider:${p.id}`, `API · ${p.name}`]),
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="AI Providers & External CLI Tools"
      subtitle="Connect Codex, Antigravity (agy), OpenCode, Claude Code, Gemini CLI, or bring your own API keys."
      size="xl"
    >
      <div className="flex flex-col h-[70vh]">
        {/* Tabs */}
        <div className="flex items-center gap-1 px-5 pt-2.5 border-b border-[var(--border)] bg-[var(--bg-panel)] shrink-0">
          {(
            [
              ["tools", `CLI Tools (${externalTools.length})`, Terminal],
              ["providers", `API Providers (${aiConfig?.providers.length ?? 0})`, Cpu],
              ["stages", "Per-Stage Defaults", Sliders],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-medium border-b-2 cursor-pointer transition-colors ${
                tab === id
                  ? "border-[var(--accent)] text-[var(--text-primary)] bg-[var(--bg-surface)] rounded-t-md"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-auto p-5 flex flex-col gap-5">
          {tab === "tools" && (
            <>
              {/* Add CLI tool */}
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-4 flex flex-col gap-3">
                <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Add Installed Coding-Agent CLI
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                  <SelectField<ToolKind>
                    label="Tool preset"
                    value={toolKind}
                    options={[
                      ["codex", "Codex CLI"],
                      ["antigravity", "Antigravity (agy)"],
                      ["opencode", "OpenCode CLI"],
                      ["claude", "Claude Code"],
                      ["gemini", "Gemini CLI"],
                      ["custom", "Custom command"],
                    ]}
                    onChange={(k) => {
                      setToolKind(k);
                      setToolName(TOOL_KIND_LABELS[k] || k);
                      setToolPath(toolPresets[k]?.exe || k);
                    }}
                  />
                  <Input
                    label="Display name"
                    value={toolName}
                    onChange={(e) => setToolName(e.target.value)}
                    placeholder="My Codex CLI"
                  />
                  <Input
                    label="Executable path or command"
                    value={toolPath}
                    onChange={(e) => setToolPath(e.target.value)}
                    placeholder="codex / agy / opencode / C:\..."
                  />
                  <Input
                    label="Extra args (optional)"
                    value={toolArgs}
                    onChange={(e) => setToolArgs(e.target.value)}
                    placeholder="Leave empty for preset"
                  />
                </div>
                <div className="flex justify-end">
                  <Button variant="primary" size="sm" onClick={addTool} disabled={busyId === "add-tool"}>
                    <Plus className="w-3.5 h-3.5" /> Add CLI Tool
                  </Button>
                </div>
              </div>

              {/* List */}
              <div className="flex flex-col gap-3">
                {externalTools.map((t) => {
                  const models = (aiConfig?.toolModels ?? {})[t.id] ?? [];
                  return (
                    <div
                      key={t.id}
                      className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-4 flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Terminal className="w-4 h-4 text-[var(--cyan)]" />
                          <span className="text-[13.5px] font-semibold">{t.name}</span>
                          <Badge tone="cyan">{TOOL_KIND_LABELS[t.kind] || t.kind}</Badge>
                          <span className="text-[11px] font-mono-code text-[var(--text-muted)]">{t.path}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button variant="subtle" size="xs" onClick={() => refreshToolModels(t.id)} disabled={busyId === `ref-${t.id}`}>
                            <RefreshCw className="w-3 h-3" /> Fetch models
                          </Button>
                          <Button variant="accent" size="xs" onClick={() => testTool(t.id)} disabled={busyId === t.id}>
                            {busyId === t.id ? <Spinner className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                            Test
                          </Button>
                          <Button
                            variant="danger"
                            size="xs"
                            onClick={async () => {
                              await api.toolsDelete(t.id);
                              await refreshAiConfig();
                              emitToast(`Removed ${t.name}`);
                            }}
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      </div>

                      {/* Models */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {models.map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-panel)] px-2 py-0.5 text-[11px] font-mono-code"
                          >
                            <button
                              type="button"
                              onClick={async () => {
                                await api.toolsStarModel(t.id, m.id);
                                await refreshAiConfig();
                              }}
                              className="cursor-pointer"
                              title="Pin / star model"
                            >
                              <Star
                                className={`w-3 h-3 ${
                                  m.starred ? "text-[var(--amber)] fill-[var(--amber)]" : "text-[var(--text-muted)]"
                                }`}
                              />
                            </button>
                            {m.id}
                          </span>
                        ))}
                        <div className="inline-flex items-center gap-1">
                          <input
                            value={toolModelInput[t.id] || ""}
                            onChange={(e) => setToolModelInput((s) => ({ ...s, [t.id]: e.target.value }))}
                            placeholder="Add model id…"
                            className="h-6 w-36 rounded border border-[var(--border)] bg-[var(--bg-input)] px-2 text-[11px] font-mono-code"
                          />
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={async () => {
                              const mid = (toolModelInput[t.id] || "").trim();
                              if (!mid) return;
                              await api.toolsAddModel(t.id, mid);
                              setToolModelInput((s) => ({ ...s, [t.id]: "" }));
                              await refreshAiConfig();
                            }}
                          >
                            <Plus className="w-3 h-3" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {externalTools.length === 0 && (
                  <div className="text-center py-6 text-[12px] text-[var(--text-muted)]">
                    No external CLI tools added yet. Add Codex, Antigravity (`agy`), OpenCode, or Claude Code above.
                  </div>
                )}
              </div>
            </>
          )}

          {tab === "providers" && (
            <>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-4 flex flex-col gap-3">
                <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Add BYO-Key LLM API Provider
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                  <SelectField<ProviderKind>
                    label="Kind"
                    value={provKind}
                    options={[
                      ["openai", "OpenAI compatible"],
                      ["anthropic", "Anthropic compatible"],
                      ["ollama", "Ollama (local)"],
                      ["lmstudio", "LM Studio (local)"],
                      ["custom", "Custom endpoint"],
                    ]}
                    onChange={setProvKind}
                  />
                  <Input
                    label="Name"
                    value={provName}
                    onChange={(e) => setProvName(e.target.value)}
                    placeholder="OpenAI / OpenRouter / Local"
                  />
                  <Input
                    label="Base URL"
                    value={provUrl}
                    onChange={(e) => setProvUrl(e.target.value)}
                    placeholder="https://api.openai.com/v1"
                  />
                  <Input
                    label="API Key (stored locally)"
                    type="password"
                    value={provKey}
                    onChange={(e) => setProvKey(e.target.value)}
                    placeholder="sk-…"
                  />
                </div>
                <div className="flex justify-end">
                  <Button variant="primary" size="sm" onClick={addProvider} disabled={busyId === "add-prov"}>
                    <Plus className="w-3.5 h-3.5" /> Add Provider
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                {(aiConfig?.providers ?? []).map((p) => {
                  const models = aiConfig?.models[p.id] ?? [];
                  return (
                    <div
                      key={p.id}
                      className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-4 flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Cpu className="w-4 h-4 text-[var(--accent)]" />
                          <span className="text-[13.5px] font-semibold">{p.name}</span>
                          <Badge tone="accent">{p.kind}</Badge>
                          <span className="text-[11px] font-mono-code text-[var(--text-muted)]">
                            {p.hasKey ? p.apiKey : "no key"} · {p.baseUrl}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button variant="subtle" size="xs" onClick={() => refreshProvModels(p.id)} disabled={busyId === `ref-${p.id}`}>
                            <RefreshCw className="w-3 h-3" /> Refresh models
                          </Button>
                          <Button variant="accent" size="xs" onClick={() => testProvider(p.id)} disabled={busyId === p.id}>
                            {busyId === p.id ? <Spinner className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                            Test
                          </Button>
                          <Button
                            variant="danger"
                            size="xs"
                            onClick={async () => {
                              await api.aiDeleteProvider(p.id);
                              await refreshAiConfig();
                              emitToast(`Removed ${p.name}`);
                            }}
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {models.slice(0, 24).map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-panel)] px-2 py-0.5 text-[11px] font-mono-code"
                          >
                            <button
                              type="button"
                              onClick={async () => {
                                await api.aiStarModel(p.id, m.id);
                                await refreshAiConfig();
                              }}
                              className="cursor-pointer"
                            >
                              <Star
                                className={`w-3 h-3 ${
                                  m.starred ? "text-[var(--amber)] fill-[var(--amber)]" : "text-[var(--text-muted)]"
                                }`}
                              />
                            </button>
                            {m.id}
                          </span>
                        ))}
                        <div className="inline-flex items-center gap-1">
                          <input
                            value={provModelInput[p.id] || ""}
                            onChange={(e) => setProvModelInput((s) => ({ ...s, [p.id]: e.target.value }))}
                            placeholder="Add model id…"
                            className="h-6 w-36 rounded border border-[var(--border)] bg-[var(--bg-input)] px-2 text-[11px] font-mono-code"
                          />
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={async () => {
                              const mid = (provModelInput[p.id] || "").trim();
                              if (!mid) return;
                              await api.aiAddModel(p.id, mid);
                              setProvModelInput((s) => ({ ...s, [p.id]: "" }));
                              await refreshAiConfig();
                            }}
                          >
                            <Plus className="w-3 h-3" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {(aiConfig?.providers.length ?? 0) === 0 && (
                  <div className="text-center py-6 text-[12px] text-[var(--text-muted)]">
                    No API providers configured. Keys stay strictly local in SQLite and are always masked.
                  </div>
                )}
              </div>
            </>
          )}

          {tab === "stages" && (
            <div className="flex flex-col gap-2.5">
              <p className="text-[12px] text-[var(--text-secondary)]">
                Choose a default API provider or local CLI tool for each stage of the studio.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(aiConfig?.stages ?? []).map((st) => {
                  const def = st.default;
                  const val = def?.toolId
                    ? `tool:${def.toolId}`
                    : def?.providerId
                      ? `provider:${def.providerId}`
                      : "";
                  return (
                    <div
                      key={st.id}
                      className="rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-3 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                          {st.label}
                        </span>
                        <Badge tone="neutral">{st.id}</Badge>
                      </div>
                      <SelectField
                        value={val}
                        options={backendOptions}
                        onChange={(v) => setStageBackend(st.id, v)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
