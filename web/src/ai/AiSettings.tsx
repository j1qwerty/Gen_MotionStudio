/** AI provider settings UI (REQ AI-6, Phase 3, studio-prompt.md section 11).
 *
 * Three sections: providers (list, add, edit, test, enable), the model manager
 * per provider (refresh, search, filter, star, manual add, remove), and stage
 * defaults (per-stage backend + model + global default, REQ AI-5). Stage
 * defaults can route through providers *or* external tools.
 */
import { useEffect, useMemo, useState } from "react";
import {
  Plug, Plus, RefreshCw, Search, Star, Trash2, KeyRound, Save, WandSparkles,
  CheckCheck, Pencil, MessageSquareWarning, Terminal, AlertCircle, CheckCircle2,
  LoaderCircle, X,
} from "lucide-react";
import { B, Input, Area, Check, Modal, Select, Tip, notice } from "../ui";
import {
  ai, errText, STAGE_LABELS, type AiConfig, type Provider,
  type ProviderKind, type ModelInfo, type StageDefault,
} from "./aiApi";
import { TOOL_KIND_LABELS, type ToolKind } from "./toolsApi";

type Draft = {
  name: string;
  kind: ProviderKind;
  baseUrl: string;
  apiKey: string;
  notes: string;
};

const EMPTY: Draft = { name: "", kind: "openai", baseUrl: "", apiKey: "", notes: "" };
const PAGE_STEP = 80;

export function AiSettings({
  close,
  onOpenTools,
}: {
  close: () => void;
  onOpenTools?: () => void;
}) {
  const [config, setConfig] = useState<AiConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [testingId, setTestingId] = useState("");
  const [refreshingId, setRefreshingId] = useState("");
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string; model: string; latencyMs?: number }>>({});
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editId, setEditId] = useState<string>("");
  const [sel, setSel] = useState<string>("");
  const [q, setQ] = useState("");
  const [starredOnly, setStarredOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE_STEP);
  const [newModel, setNewModel] = useState("");

  async function load() {
    try {
      const cfg = await ai.config();
      setConfig(cfg);
      setError("");
      if (sel && !cfg.providers.some((p) => p.id === sel)) {
        setSel("");
      }
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, []);

  const providers = config?.providers || [];
  const tools = config?.tools || [];
  const allSelModels = useMemo(() => (config && sel ? config.models[sel] || [] : []), [config, sel]);
  const filteredModels = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return allSelModels.filter((m) => {
      if (starredOnly && !m.starred) return false;
      if (!needle) return true;
      return m.id.toLowerCase().includes(needle);
    });
  }, [allSelModels, q, starredOnly]);
  const visibleModels = filteredModels.slice(0, limit);
  const selProvider = providers.find((p) => p.id === sel);

  async function add(d: Draft) {
    if (!d.baseUrl.trim() && !d.kind.startsWith("ollama") && !d.kind.startsWith("lmstudio")) {
      notice("Base URL is required for this provider");
      return;
    }
    setBusy(true);
    try {
      const created = await ai.addProvider({ ...d, notes: d.notes || "" });
      notice("Provider added: " + created.name);
      setDraft(null);
      setSel(created.id);
      await load();
    } catch (e) { notice(errText(e)); } finally { setBusy(false); }
  }
  async function saveEdit(d: Draft) {
    setBusy(true);
    try {
      await ai.updateProvider(editId, { ...d, ...(d.apiKey ? {} : { apiKey: "" }) } as Record<string, unknown>);
      notice("Provider updated");
      setDraft(null); setEditId("");
      await load();
    } catch (e) { notice(errText(e)); } finally { setBusy(false); }
  }
  async function test(id: string) {
    setTestingId(id);
    try {
      const r = await ai.testProvider(id);
      setTestResults((prev) => ({ ...prev, [id]: r }));
      notice(r.ok ? `Connected in ${r.latencyMs ?? "?"} ms via ${r.model}` : "Test failed: " + r.message);
    } catch (e) {
      const msg = errText(e);
      setTestResults((prev) => ({ ...prev, [id]: { ok: false, message: msg, model: "" } }));
      notice("Test failed: " + msg);
    } finally {
      setTestingId("");
    }
  }
  async function refreshModelsOf(id: string) {
    setRefreshingId(id);
    setSel(id);
    setQ("");
    setLimit(PAGE_STEP);
    try {
      const r = await ai.refreshModels(id);
      notice(`Fetched ${r.fetched} models (${r.models.length} total)`);
      await load();
    } catch (e) { notice("Could not fetch models: " + errText(e)); } finally { setRefreshingId(""); }
  }
  async function addManualModel() {
    const mid = newModel.trim();
    if (!sel || !mid) return;
    try {
      await ai.addModel(sel, mid);
      setNewModel("");
      await load();
      notice("Added model " + mid);
    } catch (e) { notice(errText(e)); }
  }

  return (
    <Modal wide title="AI providers & stage defaults" close={close}>
      <div className="stack">
        <div className="row wrap">
          <p className="muted grow" style={{ margin: 0 }}>
            API keys stay in the local database, shown masked, and are never exported or logged.
            AI is optional — prompts remain copyable without any provider.
          </p>
          {onOpenTools && (
            <B className="bordered" onClick={onOpenTools}>
              <Terminal size={14} /> External AI tools ({tools.length})
            </B>
          )}
        </div>

        {/* ---------------- providers ---------------- */}
        <div className="sectionHead">
          <h3>API providers ({providers.length})</h3>
          <span className="grow" />
          <B className="primary" onClick={() => { setDraft({ ...EMPTY }); setEditId(""); }}>
            <Plus /> Add provider
          </B>
        </div>

        {draft && (
          <ProviderForm
            key={editId || "new"}
            draft={draft}
            kinds={config?.kinds}
            editing={!!editId}
            busy={busy}
            onCancel={() => { setDraft(null); setEditId(""); }}
            onSave={(d) => (editId ? saveEdit(d) : add(d))}
          />
        )}

        {!loading && !providers.length && !draft && (
          <div className="emptyBox">
            <p style={{ margin: 0 }}>
              No API providers configured. Add OpenAI, Anthropic, Ollama, LM Studio, or any
              OpenAI-compatible endpoint — or use your installed{" "}
              {onOpenTools ? (
                <button type="button" className="inlineLink" onClick={onOpenTools}>
                  external AI tools
                </button>
              ) : (
                <strong>external AI tools</strong>
              )}.
            </p>
          </div>
        )}
        {providers.map((p) => {
          const tr = testResults[p.id];
          return (
            <div key={p.id} className={"providerCard " + (p.enabled ? "" : "off") + (sel === p.id ? " activeCard" : "")}>
              <div className="row wrap">
                <strong>{p.name}</strong>
                <span className="statusBadge neutral">{p.kind}</span>
                {tr && (
                  <span className={"statusBadge " + (tr.ok ? "ok" : "bad")} title={tr.message}>
                    {tr.ok ? <CheckCircle2 size={11} /> : <AlertCircle size={11} />}
                    {tr.ok ? `OK${tr.latencyMs ? ` · ${tr.latencyMs}ms` : ""}` : "Failed"}
                  </span>
                )}
                <span className="grow" />
                <Check value={p.enabled} set={(v) => ai.updateProvider(p.id, { enabled: v }).then(load).catch((e) => notice(errText(e)))} label="Enabled" />
                <B tip="Test connection" disabled={testingId === p.id} onClick={() => test(p.id)}>
                  {testingId === p.id ? <LoaderCircle size={14} className="spin" /> : <Plug size={14} />}
                  {testingId === p.id ? "Testing…" : "Test"}
                </B>
                <B tip="Refresh models" disabled={refreshingId === p.id} onClick={() => refreshModelsOf(p.id)}>
                  <RefreshCw size={14} className={refreshingId === p.id ? "spin" : ""} /> Models
                </B>
                <B tip="Edit" onClick={() => {
                  setEditId(p.id);
                  setDraft({ name: p.name, kind: p.kind, baseUrl: p.baseUrl, apiKey: "", notes: p.notes || "" });
                }}><Pencil size={14} /></B>
                <B tip="Delete provider" onClick={async () => {
                  if (!confirm(`Remove provider ${p.name}? Its models and stage defaults are cleared.`)) return;
                  try {
                    await ai.deleteProvider(p.id);
                    if (sel === p.id) setSel("");
                    notice("Provider removed");
                    await load();
                  } catch (e) { notice(errText(e)); }
                }}><Trash2 size={14} /></B>
              </div>
              <div className="row wrap" style={{ gap: 10 }}>
                <code className="pathCode truncate grow" title={p.baseUrl}>{p.baseUrl}</code>
                <small>{p.hasKey ? <><KeyRound size={12} /> {p.apiKey}</> : "No key (local)"}</small>
                <small className="muted">{p.models} model{p.models === 1 ? "" : "s"}</small>
                <B className="bordered" onClick={() => { setSel(p.id); setQ(""); setStarredOnly(false); setLimit(PAGE_STEP); }}>
                  {sel === p.id ? "Managing below" : "Manage models"}
                </B>
              </div>
              {tr && (
                <div className={"testBanner " + (tr.ok ? "ok" : "bad")}>
                  {tr.ok ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                  <span className="grow">
                    {tr.message}
                    {tr.model ? ` · ${tr.model}` : ""}
                    {tr.latencyMs ? ` · ${tr.latencyMs} ms` : ""}
                  </span>
                </div>
              )}
            </div>
          );
        })}

        {/* ---------------- model manager ---------------- */}
        {sel && selProvider && (
          <>
            <hr />
            <div className="sectionHead wrap">
              <h3>Models · {selProvider.name}</h3>
              <small className="muted">
                {filteredModels.length === allSelModels.length
                  ? `${allSelModels.length} total`
                  : `${filteredModels.length} of ${allSelModels.length} shown`}
              </small>
              <span className="grow" />
              <Check value={starredOnly} set={setStarredOnly} label="Starred only" />
              <B className="bordered" disabled={refreshingId === sel} tip="Fetch latest models from this provider" onClick={() => refreshModelsOf(sel)}>
                <RefreshCw size={14} className={refreshingId === sel ? "spin" : ""} /> Refresh
              </B>
            </div>
            <div className="row wrap">
              <div className="searchBox grow">
                <Search size={14} className="muted" />
                <input
                  aria-label="Search provider models"
                  value={q}
                  onChange={(e) => { setQ(e.target.value); setLimit(PAGE_STEP); }}
                  placeholder="gpt, claude, llama…"
                />
                {q && (
                  <button type="button" className="iconClear" aria-label="Clear search" onClick={() => setQ("")}>
                    <X size={13} />
                  </button>
                )}
              </div>
              <div className="row" style={{ gap: 6 }}>
                <input
                  aria-label="Add model manually"
                  value={newModel}
                  onChange={(e) => setNewModel(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") void addManualModel(); }}
                  placeholder="Add model id manually…"
                  style={{ width: 200 }}
                />
                <B className="bordered" disabled={!newModel.trim()} onClick={addManualModel}>
                  <Plus size={14} /> Add
                </B>
              </div>
            </div>
            <div className="modelList scroll">
              {visibleModels.map((m) => (
                <div key={m.id} className="row modelRow">
                  <B tip={m.starred ? "Unstar" : "Star — pinned to top of every list"} onClick={async () => {
                    try {
                      await ai.starModel(sel, m.id);
                      await load();
                    } catch (e) { notice(errText(e)); }
                  }}>
                    <Star className={m.starred ? "starred" : "dim"} size={14} />
                  </B>
                  <code className="grow truncate">{m.id}</code>
                  <small className="muted">{m.source}</small>
                  <B tip="Remove model" onClick={async () => {
                    try {
                      await ai.deleteModel(sel, m.id);
                      await load();
                    } catch (e) { notice(errText(e)); }
                  }}><Trash2 size={14} /></B>
                </div>
              ))}
              {filteredModels.length > limit && (
                <div className="row" style={{ justifyContent: "center", padding: 8 }}>
                  <B className="bordered" onClick={() => setLimit((n) => n + PAGE_STEP)}>
                    Show {Math.min(PAGE_STEP, filteredModels.length - limit)} more ({filteredModels.length - limit} remaining)
                  </B>
                </div>
              )}
              {!filteredModels.length && (
                <div className="emptyBox">
                  <p style={{ margin: 0 }}>
                    {allSelModels.length
                      ? "No models match your search."
                      : "No models yet. Click Refresh to fetch this provider's models, or add an ID manually."}
                  </p>
                </div>
              )}
            </div>
          </>
        )}

        {/* ---------------- stage defaults ---------------- */}
        <hr />
        <div className="sectionHead">
          <h3>Stage defaults</h3>
          <Tip>
            Assign a preferred API provider or external CLI tool per workflow stage. The global
            default applies to any stage without its own override.
          </Tip>
        </div>
        <div className="stageDefaults">
          {(config?.stages || []).map((s) => (
            <StageRow
              key={s.id + "|" + (s.default ? `${s.default.backend}:${s.default.providerId}:${s.default.toolId}:${s.default.model}` : "none")}
              stage={s.id}
              providers={providers}
              tools={tools}
              providerModels={config?.models || {}}
              toolModels={config?.toolModels || {}}
              value={s.default}
              onSaved={load}
              onClear={async () => {
                try {
                  await ai.setStageDefault(s.id, { backend: "", providerId: "", toolId: "", model: "" });
                  await load();
                } catch (e) { notice(errText(e)); }
              }}
            />
          ))}
        </div>
        <GlobalDefault
          key={"global|" + (config?.default ? `${config.default.backend}:${config.default.providerId}:${config.default.toolId}:${config.default.model}` : "none")}
          providers={providers}
          tools={tools}
          providerModels={config?.models || {}}
          toolModels={config?.toolModels || {}}
          value={config?.default || null}
          onSaved={load}
          onClear={async () => {
            try {
              await ai.setGlobalDefault({ backend: "", providerId: "", toolId: "", model: "" });
              await load();
            } catch (e) { notice(errText(e)); }
          }}
        />
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row end">
          <B className="primary" onClick={close}><CheckCheck /> Done</B>
        </div>
      </div>
    </Modal>
  );
}

function ProviderForm({
  draft, kinds, editing, busy, onSave, onCancel,
}: {
  draft: Draft;
  kinds?: Record<string, { label: string; baseUrl: string; needsKey: boolean }>;
  editing: boolean;
  busy: boolean;
  onSave: (d: Draft) => void;
  onCancel: () => void;
}) {
  const [d, set] = useState<Draft>(draft);
  const preset = kinds?.[d.kind];
  return (
    <div className="providerForm stack">
      <div className="row wrap">
        <Select
          label="Provider type"
          value={d.kind}
          options={(Object.keys(kinds || {}) as ProviderKind[]).map((k) => [k, (kinds || {})[k]?.label || k])}
          set={(kind) => {
            const base = (kinds || {})[kind]?.baseUrl || "";
            set({ ...d, kind, baseUrl: base || d.baseUrl });
          }}
        />
        <Input label="Name" value={d.name} set={(name) => set({ ...d, name })} placeholder="My OpenAI key" />
      </div>
      <Input label="Base URL" value={d.baseUrl} set={(baseUrl) => set({ ...d, baseUrl })} placeholder={preset?.baseUrl || "https://…/v1"} />
      <Input
        label={editing ? "API key (leave blank to keep current)" : "API key"}
        value={d.apiKey}
        set={(apiKey) => set({ ...d, apiKey })}
        placeholder={preset?.needsKey === false ? "not required for local servers" : "sk-…"}
        type="password"
      />
      <Area label="Notes (optional)" value={d.notes} set={(notes) => set({ ...d, notes })} rows={1} />
      <div className="row end">
        <small className="muted grow">{preset?.label}</small>
        <B onClick={onCancel}>Cancel</B>
        <B className="primary" disabled={busy} onClick={() => onSave(d)}><Save /> {editing ? "Save" : "Add"}</B>
      </div>
    </div>
  );
}

function StageRow({
  stage, providers, tools, providerModels, toolModels, value, onClear, onSaved,
}: {
  stage: string;
  providers: Provider[];
  tools: AiConfig["tools"];
  providerModels: Record<string, ModelInfo[]>;
  toolModels: Record<string, ModelInfo[]>;
  value: StageDefault | null;
  onClear: () => void;
  onSaved: () => Promise<void>;
}) {
  return (
    <div className="row wrap stageRow" data-stage={stage}>
      <label className="stageLabel">{STAGE_LABELS[stage] || stage}</label>
      <BackendPicker
        providers={providers}
        tools={tools}
        providerModels={providerModels}
        toolModels={toolModels}
        value={value}
        stage={stage}
        onSet={async (d) => {
          await ai.setStageDefault(stage, d);
          await onSaved();
          notice(`Default for ${STAGE_LABELS[stage] || stage} set`);
        }}
      />
      <span className="grow" />
      {value && (
        <B tip="Clear stage default" onClick={onClear}><Trash2 size={14} /></B>
      )}
    </div>
  );
}

function GlobalDefault({
  providers, tools, providerModels, toolModels, value, onClear, onSaved,
}: {
  providers: Provider[];
  tools: AiConfig["tools"];
  providerModels: Record<string, ModelInfo[]>;
  toolModels: Record<string, ModelInfo[]>;
  value: StageDefault | null;
  onClear: () => void;
  onSaved: () => Promise<void>;
}) {
  return (
    <div className="row wrap stageRow globalRow">
      <label className="stageLabel"><MessageSquareWarning size={12} /> Global default</label>
      <BackendPicker
        providers={providers}
        tools={tools}
        providerModels={providerModels}
        toolModels={toolModels}
        value={value}
        stage=""
        onSet={async (d) => {
          await ai.setGlobalDefault(d);
          await onSaved();
          notice("Global default set");
        }}
      />
      <span className="grow" />
      {value && <B tip="Clear global default" onClick={onClear}><Trash2 size={14} /></B>}
    </div>
  );
}

function BackendPicker({
  providers, tools, providerModels, toolModels, value, stage, onSet,
}: {
  providers: Provider[];
  tools: AiConfig["tools"];
  providerModels: Record<string, ModelInfo[]>;
  toolModels: Record<string, ModelInfo[]>;
  value: StageDefault | null;
  stage: string;
  onSet: (d: { backend: string; providerId: string; toolId: string; model: string }) => Promise<void>;
}) {
  const isToolDefault = value?.backend === "tool" || (!value?.backend && !!value?.toolId);
  const enabledProviders = providers.filter((p) => p.enabled);
  const enabledTools = (tools || []).filter((t) => t.enabled);
  const defaultBackend = value ? (isToolDefault ? "tool" : "provider") : (enabledTools.length && !enabledProviders.length ? "tool" : "provider");
  const [backend, setBackend] = useState<string>(defaultBackend);
  const [pid, setPid] = useState(value?.providerId || "");
  const [tid, setTid] = useState(value?.toolId || "");
  const [model, setModel] = useState(value?.model || "");
  const [saving, setSaving] = useState(false);

  const rows = backend === "tool" ? (toolModels[tid] || []) : (providerModels[pid] || []);
  const listId = `models-${stage || "global"}-${backend}-${pid || tid}`;

  return (
    <>
      <Select
        label=""
        value={backend}
        options={[["provider", "API provider"] as [string, string], ["tool", "External tool"] as [string, string]]}
        set={(b) => { setBackend(b); setModel(""); }}
      />
      {backend === "provider" ? (
        <Select
          label=""
          value={pid}
          options={[["", "— provider —"] as [string, string], ...enabledProviders.map((p) => [p.id, p.name] as [string, string])]}
          set={(v) => { setPid(v); setModel(""); }}
        />
      ) : (
        <Select
          label=""
          value={tid}
          options={[["", "— tool —"] as [string, string], ...enabledTools.map((t) => [t.id, `${t.name} (${TOOL_KIND_LABELS[t.kind as ToolKind] || t.kind})`] as [string, string])]}
          set={(v) => { setTid(v); setModel(""); }}
        />
      )}
      <div className="modelCombo">
        <input
          list={listId}
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder={backend === "tool" ? "Search or default model…" : "Search or type model…"}
          aria-label="Model"
        />
        <datalist id={listId}>
          {rows.map((m) => (
            <option key={m.id} value={m.id}>
              {m.starred ? "★ " : ""}{m.id}
            </option>
          ))}
        </datalist>
      </div>
      <B
        className="bordered"
        disabled={saving || (backend === "provider" ? (!pid || !model.trim()) : !tid)}
        onClick={async () => {
          setSaving(true);
          try {
            await onSet(backend === "tool"
              ? { backend: "tool", providerId: "", toolId: tid, model: model.trim() }
              : { backend: "provider", providerId: pid, toolId: "", model: model.trim() });
          } catch (e) { notice(errText(e)); } finally { setSaving(false); }
        }}
      >
        <WandSparkles size={14} /> {saving ? "Saving…" : "Set"}
      </B>
      {value && (
        <span className="statusBadge ok" title={`${value.backend}: ${value.model || "tool default"}`}>
          {value.backend === "tool" ? <Terminal size={11} /> : <CheckCircle2 size={11} />}
          {value.model || "tool default"}
        </span>
      )}
    </>
  );
}
