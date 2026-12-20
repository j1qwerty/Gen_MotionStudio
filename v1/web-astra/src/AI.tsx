import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Cpu,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Star,
  Terminal,
  Trash2,
  WandSparkles,
  X,
} from "lucide-react";
import { api } from "./ui";
import "./ai.css";

type Model = { id: string; starred: boolean; source?: string };
type Provider = {
  id: string;
  name: string;
  kind: string;
  baseUrl: string;
  apiKey?: string;
  hasKey?: boolean;
  enabled: boolean;
  notes?: string;
};
type Tool = {
  id: string;
  name: string;
  kind: string;
  path: string;
  args: string;
  modelFlag: string;
  template?: string;
  timeoutSec?: number;
  enabled: boolean;
  notes?: string;
};
type Config = {
  providers: Provider[];
  kinds: Record<string, { label: string; baseUrl: string; needsKey?: boolean }>;
  models: Record<string, Model[]>;
  tools?: Tool[];
  toolKinds?: Record<string, { label: string; exe: string; modelFlag: string }>;
  toolModels?: Record<string, Model[]>;
  stages: {
    id: string;
    label: string;
    default?: {
      backend: string;
      providerId: string;
      toolId: string;
      model: string;
    } | null;
  }[];
  default?: {
    backend: string;
    providerId: string;
    toolId: string;
    model: string;
  } | null;
};
const emptyConfig: Config = {
  providers: [],
  kinds: {},
  models: {},
  stages: [],
};
const stages = [
  "character",
  "scene",
  "animation",
  "effect",
  "style",
  "palette",
  "sound",
  "dialogue",
  "video",
  "patch",
];
const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export async function generate(
  stage: string,
  prompt: string,
  options: { providerId?: string; toolId?: string; model?: string } = {},
): Promise<string> {
  const result = await api<{ text: string; error?: string }>("ai/generate", {
    stage,
    prompt,
    ...options,
  });
  if (result.error) throw new Error(result.error);
  return result.text;
}

export function Generator({
  stage,
  prompt,
  onResult,
  openSettings,
  disabled,
}: {
  stage: string;
  prompt: string;
  onResult: (text: string, source: string) => void;
  openSettings: () => void;
  disabled?: boolean;
}) {
  const [config, setConfig] = useState<Config>(emptyConfig),
    [backend, setBackend] = useState(""),
    [model, setModel] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const load = () =>
      api<Config>("ai/config")
        .then((c) => active && setConfig(c))
        .catch((e) => active && setError(String(e)));
    void load();
    window.addEventListener("connections", load);
    return () => {
      active = false;
      window.removeEventListener("connections", load);
    };
  }, []);
  const selectedProvider = config.providers.find((p) => p.id === backend),
    selectedTool = (config.tools || []).find((t) => t.id === backend);
  const models = selectedTool
    ? config.toolModels?.[backend] || []
    : config.models[backend] || [];
  useEffect(() => {
    const d =
      config.stages.find((s) => s.id === stage)?.default || config.default;
    if (d && !backend) {
      setBackend(d.toolId || d.providerId);
      setModel(d.model);
    }
  }, [config, stage, backend]);
  return (
    <div className="ms-gen">
      <div className="ms-gen-picks">
        <select
          aria-label="Provider or tool"
          value={backend}
          onChange={(e) => {
            setBackend(e.target.value);
            setModel("");
          }}
        >
          <option value="">Choose backend</option>
          <optgroup label="API providers">
            {config.providers
              .filter((p) => p.enabled)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </optgroup>
          <optgroup label="Local tools">
            {(config.tools || [])
              .filter((t) => t.enabled)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </optgroup>
        </select>
        <select
          aria-label="Model"
          value={model}
          onChange={(e) => setModel(e.target.value)}
        >
          <option value="">Default model</option>
          {[
            ...models.filter((m) => m.starred),
            ...models.filter((m) => !m.starred),
          ].map((m) => (
            <option key={m.id} value={m.id}>
              {m.starred ? "★ " : ""}
              {m.id}
            </option>
          ))}
        </select>
        <button title="AI settings" onClick={openSettings}>
          <Settings2 size={15} />
        </button>
      </div>
      <button
        className="primary ms-generate"
        disabled={disabled || busy || !prompt.trim() || !backend}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const text = await generate(
              stage,
              prompt,
              selectedTool
                ? { toolId: backend, model }
                : { providerId: backend, model },
            );
            onResult(
              text,
              selectedTool?.name || selectedProvider?.name || backend,
            );
          } catch (e) {
            setError(String((e as Error).message || e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <WandSparkles size={15} />
        {busy ? "Generating…" : "Generate"}
      </button>
      {error && <small className="ms-error">{error}</small>}
    </div>
  );
}

export function AISettings() {
  const [config, setConfig] = useState<Config>(emptyConfig),
    [tab, setTab] = useState<"providers" | "tools" | "stages">("providers"),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [query, setQuery] = useState(""),
    [modelDraft, setModelDraft] = useState(""),
    [selected, setSelected] = useState("");
  const [form, setForm] = useState({
      name: "",
      kind: "openai",
      baseUrl: "https://api.openai.com/v1",
      apiKey: "",
      notes: "",
    }),
    [editId, setEditId] = useState("");
  const [toolForm, setToolForm] = useState({
      name: "",
      kind: "codex",
      path: "",
      args: "",
      modelFlag: "-m",
      template: "",
      timeoutSec: 600,
      notes: "",
    }),
    [toolEditId, setToolEditId] = useState("");
  const reload = () =>
    api<Config>("ai/config")
      .then((c) => {
        setConfig(c);
        setSelected((s) => s || c.providers[0]?.id || c.tools?.[0]?.id || "");
      })
      .catch((e) => setMessage(String(e)));
  useEffect(() => {
    void reload();
  }, []);
  const run = async (fn: () => Promise<unknown>, done = "Saved") => {
    setBusy(true);
    setMessage("");
    try {
      const result = (await fn()) as
        { ok?: boolean; message?: string } | undefined;
      if (result?.ok === false)
        throw Error(result.message || "Connection failed");
      await reload();
      setMessage(result?.message || done);
    } catch (e) {
      setMessage(String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  };
  const provider = config.providers.find((p) => p.id === selected),
    tool = (config.tools || []).find((t) => t.id === selected),
    rows = provider
      ? config.models[selected] || []
      : config.toolModels?.[selected] || [];
  const visible = useMemo(
    () =>
      rows
        .filter((m) => m.id.toLowerCase().includes(query.toLowerCase()))
        .sort(
          (a, b) =>
            Number(b.starred) - Number(a.starred) || a.id.localeCompare(b.id),
        ),
    [rows, query],
  );
  const toggleStar = (id: string) =>
    run(
      () =>
        provider
          ? api(
              `ai/providers/${selected}/models/${encodeURIComponent(id)}/star`,
              {},
            )
          : api(`tools/list/${selected}/models/star`, { id }),
      "Model preference updated",
    );
  return (
    <div className="ms-ai">
      <header className="ms-ai-head">
        <div className="ms-ai-icon">
          <Cpu size={20} />
        </div>
        <div>
          <h2>AI connections</h2>
          <p>Configure API models and local coding agents for every stage.</p>
        </div>
      </header>
      <nav className="ms-ai-tabs">
        {(["providers", "tools", "stages"] as const).map((t) => (
          <button
            className={tab === t ? "active" : ""}
            key={t}
            onClick={() => setTab(t)}
          >
            {t === "providers" ? (
              <>
                <KeyRound size={14} /> API providers
              </>
            ) : t === "tools" ? (
              <>
                <Terminal size={14} /> CLI tools
              </>
            ) : (
              <>
                <WandSparkles size={14} /> Stage defaults
              </>
            )}
          </button>
        ))}
      </nav>
      {tab === "providers" && (
        <section>
          <div className="ms-ai-title">
            <div>
              <h3>API providers</h3>
              <p>OpenAI compatible, Anthropic, Ollama and local endpoints.</p>
            </div>
          </div>
          <div className="ms-ai-form">
            <input
              placeholder="Connection name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <select
              value={form.kind}
              onChange={(e) => {
                const kind = e.target.value;
                setForm({
                  ...form,
                  kind,
                  baseUrl: config.kinds[kind]?.baseUrl || form.baseUrl,
                });
              }}
            >
              {Object.entries(config.kinds).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
            <input
              className="wide"
              placeholder="Base URL"
              value={form.baseUrl}
              onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
            />
            <input
              className="wide"
              type="password"
              placeholder={
                editId
                  ? "New API key (leave blank to keep current)"
                  : "API key (stored locally)"
              }
              value={form.apiKey}
              onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
            />
            <button
              className="primary"
              disabled={busy || !form.name.trim()}
              onClick={() =>
                run(
                  () =>
                    editId
                      ? api(
                          `ai/providers/${editId}`,
                          {
                            ...form,
                            ...(!form.apiKey ? { apiKey: undefined } : {}),
                          },
                          "PUT",
                        )
                      : api("ai/providers", form),
                  editId ? "Provider updated" : "Provider added",
                ).then(() => {
                  setEditId("");
                  setForm({
                    name: "",
                    kind: "openai",
                    baseUrl:
                      config.kinds.openai?.baseUrl ||
                      "https://api.openai.com/v1",
                    apiKey: "",
                    notes: "",
                  });
                })
              }
            >
              {editId ? <Check size={15} /> : <Plus size={15} />}{" "}
              {editId ? "Save provider" : "Add provider"}
            </button>
            {editId && (
              <button
                onClick={() => {
                  setEditId("");
                  setForm({
                    name: "",
                    kind: "openai",
                    baseUrl:
                      config.kinds.openai?.baseUrl ||
                      "https://api.openai.com/v1",
                    apiKey: "",
                    notes: "",
                  });
                }}
              >
                Cancel
              </button>
            )}
          </div>
          <div className="ms-ai-list">
            {config.providers.map((p) => (
              <article
                className={selected === p.id ? "selected" : ""}
                key={p.id}
                onClick={() => setSelected(p.id)}
              >
                <div className="ms-ai-item-icon">
                  <KeyRound size={16} />
                </div>
                <div className="ms-ai-item-main">
                  <b>{p.name}</b>
                  <small>
                    {p.baseUrl} · {p.hasKey ? "Key saved" : "No key"}
                  </small>
                </div>
                <button
                  title={p.enabled ? "Disable" : "Enable"}
                  onClick={(e) => {
                    e.stopPropagation();
                    void run(() =>
                      api(
                        `ai/providers/${p.id}`,
                        { enabled: !p.enabled },
                        "PUT",
                      ),
                    );
                  }}
                >
                  {p.enabled ? <Check size={15} /> : <X size={15} />}
                </button>
                <button
                  title="Test connection"
                  onClick={(e) => {
                    e.stopPropagation();
                    void run(
                      () => api(`ai/providers/${p.id}/test`, {}),
                      "Connection test complete",
                    );
                  }}
                >
                  Test
                </button>
                <button
                  title="Edit provider"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditId(p.id);
                    setForm({
                      name: p.name,
                      kind: p.kind,
                      baseUrl: p.baseUrl,
                      apiKey: "",
                      notes: p.notes || "",
                    });
                  }}
                >
                  <Pencil size={14} />
                </button>
                <button
                  title="Fetch models"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelected(p.id);
                    void run(
                      () => api(`ai/providers/${p.id}/models/refresh`, {}),
                      "Models refreshed",
                    );
                  }}
                >
                  <RefreshCw size={14} />
                </button>
                <button
                  title="Remove"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm("Remove this provider and its models?"))
                      void run(
                        () => api(`ai/providers/${p.id}`, undefined, "DELETE"),
                        "Provider removed",
                      );
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
      {tab === "tools" && (
        <section>
          <div className="ms-ai-title">
            <div>
              <h3>Local CLI tools</h3>
              <p>
                Use installed agents with per-tool command paths and model
                arguments.
              </p>
            </div>
          </div>
          <div className="ms-ai-form">
            <input
              placeholder="Tool name"
              value={toolForm.name}
              onChange={(e) =>
                setToolForm({ ...toolForm, name: e.target.value })
              }
            />
            <select
              value={toolForm.kind}
              onChange={(e) =>
                setToolForm({
                  ...toolForm,
                  kind: e.target.value,
                  modelFlag:
                    config.toolKinds?.[e.target.value]?.modelFlag || "",
                  path: config.toolKinds?.[e.target.value]?.exe || "",
                })
              }
            >
              {Object.entries(config.toolKinds || {}).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
            <input
              className="wide"
              placeholder="Executable path"
              value={toolForm.path}
              onChange={(e) =>
                setToolForm({ ...toolForm, path: e.target.value })
              }
            />
            <input
              placeholder="Arguments"
              value={toolForm.args}
              onChange={(e) =>
                setToolForm({ ...toolForm, args: e.target.value })
              }
            />
            <input
              placeholder="Model flag"
              value={toolForm.modelFlag}
              onChange={(e) =>
                setToolForm({ ...toolForm, modelFlag: e.target.value })
              }
            />
            <label>
              Timeout (seconds)
              <input
                type="number"
                min={15}
                max={7200}
                value={toolForm.timeoutSec}
                onChange={(e) =>
                  setToolForm({
                    ...toolForm,
                    timeoutSec: Number(e.target.value),
                  })
                }
              />
            </label>
            {toolForm.kind === "custom" && (
              <label>
                Argument template
                <input
                  placeholder="{prompt}"
                  value={toolForm.template}
                  onChange={(e) =>
                    setToolForm({ ...toolForm, template: e.target.value })
                  }
                />
              </label>
            )}
            <button
              className="primary"
              disabled={busy || !toolForm.name.trim() || !toolForm.path.trim()}
              onClick={() =>
                run(
                  () =>
                    toolEditId
                      ? api(`tools/list/${toolEditId}`, toolForm, "PUT")
                      : api("tools/list", toolForm),
                  toolEditId ? "Tool updated" : "Tool added",
                ).then(() => {
                  setToolEditId("");
                  setToolForm({
                    name: "",
                    kind: "codex",
                    path: "",
                    args: "",
                    modelFlag: "-m",
                    template: "",
                    timeoutSec: 600,
                    notes: "",
                  });
                })
              }
            >
              {toolEditId ? <Check size={15} /> : <Plus size={15} />}{" "}
              {toolEditId ? "Save tool" : "Add tool"}
            </button>
            {toolEditId && (
              <button
                onClick={() => {
                  setToolEditId("");
                  setToolForm({
                    name: "",
                    kind: "codex",
                    path: "",
                    args: "",
                    modelFlag: "-m",
                    template: "",
                    timeoutSec: 600,
                    notes: "",
                  });
                }}
              >
                Cancel
              </button>
            )}
          </div>
          <div className="ms-ai-list">
            {(config.tools || []).map((t) => (
              <article
                className={selected === t.id ? "selected" : ""}
                key={t.id}
                onClick={() => setSelected(t.id)}
              >
                <div className="ms-ai-item-icon">
                  <Terminal size={16} />
                </div>
                <div className="ms-ai-item-main">
                  <b>{t.name}</b>
                  <small>{t.path}</small>
                </div>
                <button
                  title={t.enabled ? "Disable" : "Enable"}
                  onClick={(e) => {
                    e.stopPropagation();
                    void run(() =>
                      api(`tools/list/${t.id}`, { enabled: !t.enabled }, "PUT"),
                    );
                  }}
                >
                  {t.enabled ? <Check size={15} /> : <X size={15} />}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    void run(
                      () => api(`tools/list/${t.id}/test`, {}),
                      "Tool test complete",
                    );
                  }}
                >
                  Test
                </button>
                <button
                  title="Edit tool"
                  onClick={(e) => {
                    e.stopPropagation();
                    setToolEditId(t.id);
                    setToolForm({
                      name: t.name,
                      kind: t.kind,
                      path: t.path,
                      args: t.args || "",
                      modelFlag: t.modelFlag || "",
                      template: t.template || "",
                      timeoutSec: t.timeoutSec || 600,
                      notes: t.notes || "",
                    });
                  }}
                >
                  <Pencil size={14} />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm("Remove this CLI connection and its models?"))
                      void run(
                        () => api(`tools/list/${t.id}`, undefined, "DELETE"),
                        "Tool removed",
                      );
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
      {(tab === "providers" || tab === "tools") && (provider || tool) && (
        <section className="ms-models">
          <div className="ms-ai-title">
            <div>
              <h3>Models · {(provider || tool)?.name}</h3>
              <p>Star models to pin them in generation selectors.</p>
            </div>
            <button
              onClick={() =>
                void run(
                  () =>
                    provider
                      ? api(`ai/providers/${selected}/models/refresh`, {})
                      : api(`tools/list/${selected}/models/refresh`, {}),
                  "Model list refreshed",
                )
              }
            >
              <RefreshCw size={14} /> Fetch latest
            </button>
          </div>
          <div className="ms-model-add">
            <label>
              <Search size={15} />
              <input
                placeholder="Search models"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <input
              placeholder="Add model ID"
              value={modelDraft}
              onChange={(e) => setModelDraft(e.target.value)}
            />
            <button
              onClick={() =>
                run(
                  () =>
                    provider
                      ? api(`ai/providers/${selected}/models`, {
                          id: modelDraft,
                        })
                      : api(`tools/list/${selected}/models`, {
                          id: modelDraft,
                        }),
                  "Model added",
                ).then(() => setModelDraft(""))
              }
              disabled={!modelDraft.trim()}
            >
              <Plus size={14} /> Add
            </button>
          </div>
          <div className="ms-model-list">
            {visible.map((m) => (
              <div key={m.id}>
                <button
                  title="Star model"
                  onClick={() => void toggleStar(m.id)}
                  className={m.starred ? "starred" : ""}
                >
                  <Star size={15} fill={m.starred ? "currentColor" : "none"} />
                </button>
                <code>{m.id}</code>
                <small>{m.source || "configured"}</small>
                <button
                  title="Remove model"
                  onClick={() =>
                    void run(() =>
                      provider
                        ? api(
                            `ai/providers/${selected}/models/${encodeURIComponent(m.id)}`,
                            undefined,
                            "DELETE",
                          )
                        : api(
                            `tools/list/${selected}/models/${encodeURIComponent(m.id)}`,
                            undefined,
                            "DELETE",
                          ),
                    )
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      {tab === "stages" && (
        <section>
          <div className="ms-ai-title">
            <div>
              <h3>Stage defaults</h3>
              <p>
                Choose a preferred backend and model for each generation stage.
              </p>
            </div>
          </div>
          <div className="ms-stage-list">
            <div className="ms-global-default">
              <label>Global default</label>
              <select
                value={
                  config.default?.toolId || config.default?.providerId || ""
                }
                onChange={(e) => {
                  const id = e.target.value,
                    isTool = (config.tools || []).some((t) => t.id === id);
                  void run(
                    () =>
                      api(
                        "ai/default",
                        {
                          backend: !id ? "" : isTool ? "tool" : "provider",
                          providerId: isTool ? "" : id,
                          toolId: isTool ? id : "",
                          model: "",
                        },
                        "PUT",
                      ),
                    "Global backend updated",
                  );
                }}
              >
                <option value="">Choose backend</option>
                {config.providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                {(config.tools || []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · CLI
                  </option>
                ))}
              </select>
              <select
                value={config.default?.model || ""}
                onChange={(e) => {
                  const d = config.default;
                  if (d)
                    void run(
                      () =>
                        api(
                          "ai/default",
                          {
                            backend: d.backend,
                            providerId: d.providerId,
                            toolId: d.toolId,
                            model: e.target.value,
                          },
                          "PUT",
                        ),
                      "Global model updated",
                    );
                }}
              >
                <option value="">Choose model</option>
                {[
                  ...((config.default?.toolId
                    ? config.toolModels?.[config.default.toolId]
                    : config.models[config.default?.providerId || ""]) || []),
                ].map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.starred ? "★ " : ""}
                    {m.id}
                  </option>
                ))}
              </select>
            </div>
            {stages.map((s) => {
              const d = config.stages.find((x) => x.id === s)?.default,
                effective = d || config.default;
              return (
                <div key={s}>
                  <label>{label(s)}</label>
                  <select
                    value={d?.toolId || d?.providerId || ""}
                    onChange={(e) => {
                      const id = e.target.value,
                        isTool = (config.tools || []).some((t) => t.id === id);
                      void run(
                        () =>
                          api(
                            `ai/stages/${s}`,
                            {
                              backend: !id ? "" : isTool ? "tool" : "provider",
                              providerId: isTool ? "" : id,
                              toolId: isTool ? id : "",
                              model: "",
                            },
                            "PUT",
                          ),
                        "Stage backend updated",
                      );
                    }}
                  >
                    <option value="">Use global default</option>
                    {config.providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                    {(config.tools || []).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} · CLI
                      </option>
                    ))}
                  </select>
                  <select
                    value={d?.model || ""}
                    onChange={(e) => {
                      if (!effective) return;
                      const backend = d || effective;
                      void run(
                        () =>
                          api(
                            `ai/stages/${s}`,
                            {
                              backend: backend.backend,
                              providerId: backend.providerId,
                              toolId: backend.toolId,
                              model: e.target.value,
                            },
                            "PUT",
                          ),
                        "Stage model updated",
                      );
                    }}
                  >
                    <option value="">
                      {effective?.model
                        ? `Inherited · ${effective.model}`
                        : "Choose model"}
                    </option>
                    {[
                      ...((effective?.toolId
                        ? config.toolModels?.[effective.toolId]
                        : config.models[effective?.providerId || ""]) || []),
                    ].map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.starred ? "★ " : ""}
                        {m.id}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {message && (
        <div className="ms-ai-message" role="status">
          {message}
          <button onClick={() => setMessage("")}>
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
