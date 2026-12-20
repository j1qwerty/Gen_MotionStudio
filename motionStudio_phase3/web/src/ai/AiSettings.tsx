/** AI provider settings UI (REQ AI-6, Phase 3, studio-prompt.md section 11).

Three sections: providers (list, add, edit, test, enable), the model manager
per provider (refresh, search, star, manual add, remove), and stage defaults
(per-stage provider/model + global default, REQ AI-5). Keys are stored
locally and only shown masked.
*/
import { useEffect, useMemo, useState } from "react";
import {
  Plug, Plus, RefreshCw, Search, Star, Trash2, KeyRound, Save, WandSparkles,
  CheckCheck, Pencil, MessageSquareWarning,
} from "lucide-react";
import { B, Input, Area, Check, Modal, Select, notice, F } from "../ui";
import { ai, errText, STAGE_LABELS, type AiConfig, type Provider, type ProviderKind, type ModelInfo } from "./aiApi";

type Draft = {
  name: string;
  kind: ProviderKind;
  baseUrl: string;
  apiKey: string;
  notes: string;
};

const EMPTY: Draft = { name: "", kind: "openai", baseUrl: "", apiKey: "", notes: "" };

export function AiSettings({ close }: { close: () => void }) {
  const [config, setConfig] = useState<AiConfig | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editId, setEditId] = useState<string>("");
  const [sel, setSel] = useState<string>(""); // provider whose models are managed
  const [q, setQ] = useState("");
  const [newModel, setNewModel] = useState("");

  async function load() {
    try {
      setConfig(await ai.config());
      setError("");
    } catch (e) {
      setError(errText(e));
    }
  }
  useEffect(() => { load(); }, []);

  const providers = config?.providers || [];
  const models = useMemo(() => {
    if (!config || !sel) return [];
    let rows = config.models[sel] || [];
    if (q) rows = rows.filter((m) => m.id.toLowerCase().includes(q.toLowerCase()));
    return rows;
  }, [config, sel, q]);
  const selProvider = providers.find((p) => p.id === sel);

  async function add(d: Draft) {
    if (!d.baseUrl.trim() && !d.kind.startsWith("ollama")) {
      notice("Base URL is required for custom endpoints");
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
    notice("Testing connection…");
    try {
      const r = await ai.testProvider(id);
      notice(r.ok ? `Connected in ${r.latencyMs ?? "?"} ms via ${r.model}` : "Test failed: " + r.message);
    } catch (e) { notice(errText(e)); }
  }
  async function refreshModelsOf(id: string) {
    setBusy(true);
    try {
      const r = await ai.refreshModels(id);
      notice(`Fetched ${r.fetched} models (${r.models.length} total)`);
      await load();
    } catch (e) { notice(errText(e)); } finally { setBusy(false); }
  }

  return (
    <Modal wide title="AI providers & models" close={close}>
      <div className="stack">
        <p className="muted">
          Keys are stored only in the local app database, never sent anywhere except to the
          provider you configure, and never included in exports or logs. AI is optional —
          the studio works fully with no providers (prompts stay copyable).
        </p>

        {/* ---------------- providers ---------------- */}
        <div className="sectionHead">
          <h3>Providers</h3>
          <span className="grow" />
          <B
            className="primary"
            onClick={() => { setDraft({ ...EMPTY }); setEditId(""); }}
          >
            <Plus /> Add provider
          </B>
        </div>

        {draft && (
          <ProviderForm
            draft={draft}
            kinds={config?.kinds}
            editing={!!editId}
            busy={busy}
            onCancel={() => { setDraft(null); setEditId(""); }}
            onSave={(d) => (editId ? saveEdit(d) : add(d))}
          />
        )}

        {!providers.length && !draft && (
          <p className="muted">No providers configured. Add one above (OpenAI, Anthropic, Ollama, LM Studio, or any ChatGPT-compatible endpoint).</p>
        )}
        {providers.map((p) => (
          <div key={p.id} className={"providerCard " + (p.enabled ? "" : "off")}>
            <div className="row wrap">
              <strong>{p.name}</strong>
              <small className="muted">{p.kind}</small>
              <small className="muted">{p.baseUrl}</small>
              <span className="grow" />
              <Check value={p.enabled} set={(v) => ai.updateProvider(p.id, { enabled: v }).then(load)} label="Enabled" />
              <B tip="Test connection" onClick={() => test(p.id)}><Plug /> Test</B>
              <B tip="Refresh models" onClick={() => refreshModelsOf(p.id)}><RefreshCw /> Models</B>
              <B tip="Edit" onClick={() => {
                setEditId(p.id);
                setDraft({ name: p.name, kind: p.kind, baseUrl: p.baseUrl, apiKey: "", notes: p.notes || "" });
              }}><Pencil /></B>
              <B tip="Delete provider" onClick={async () => {
                if (!confirm(`Remove provider ${p.name}? Its models and stage defaults are cleared.`)) return;
                await ai.deleteProvider(p.id); notice("Provider removed"); await load();
              }}><Trash2 /></B>
            </div>
            <div className="row wrap">
              <small>{p.hasKey ? <><KeyRound size={12} /> {p.apiKey}</> : "No key (local server)"}</small>
              <small className="muted">{p.models} models · {sel === p.id ? "managing below" : ""}</small>
              <span className="grow" />
              <B className="bordered" onClick={() => setSel(p.id)}>Manage models</B>
            </div>
          </div>
        ))}

        {/* ---------------- model manager ---------------- */}
        {sel && selProvider && (
          <>
            <hr />
            <div className="sectionHead">
              <h3>Models · {selProvider.name}</h3>
              <span className="grow" />
              <B tip="Fetch latest models from this provider" onClick={() => refreshModelsOf(sel)}><RefreshCw /> Refresh</B>
            </div>
            <div className="row wrap">
              <F label="Search models">
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="gpt, claude, llama…" />
              </F>
              <F label="Add model manually">
                <div className="row">
                  <input value={newModel} onChange={(e) => setNewModel(e.target.value)} placeholder="model id" />
                  <B disabled={!newModel.trim()} onClick={async () => {
                    await ai.addModel(sel, newModel.trim());
                    setNewModel(""); await load();
                  }}><Plus /> Add</B>
                </div>
              </F>
            </div>
            <div className="modelList scroll">
              {models.map((m) => (
                <div key={m.id} className="row modelRow">
                  <B tip={m.starred ? "Unstar" : "Star — pinned to top of every list"} onClick={async () => {
                    await ai.starModel(sel, m.id); await load();
                  }}>
                    <Star className={m.starred ? "starred" : "dim"} size={14} />
                  </B>
                  <code>{m.id}</code>
                  <small className="muted">{m.source}</small>
                  <span className="grow" />
                  <B tip="Remove model" onClick={async () => {
                    await ai.deleteModel(sel, m.id); await load();
                  }}><Trash2 size={14} /></B>
                </div>
              ))}
              {!models.length && (
                <p className="muted">No models yet. Refresh to fetch the provider's list, or add ids manually.</p>
              )}
            </div>
          </>
        )}

        {/* ---------------- stage defaults ---------------- */}
        <hr />
        <div className="sectionHead">
          <h3>Stage defaults</h3>
        </div>
        <p className="muted">
          Each stage of the app can use a different provider and model (REQ AI-5). The
          global default applies to stages without their own default.
        </p>
        <div className="stageDefaults">
          {(config?.stages || []).map((s) => (
            <StageRow
              key={s.id}
              stage={s.id}
              providers={providers}
              models={config?.models || {}}
              value={s.default}
              onClear={async () => { await ai.setStageDefault(s.id, { backend: "", providerId: "", model: "" }); await load(); }}
            />
          ))}
        </div>
        <GlobalDefault
          providers={providers}
          models={config?.models || {}}
          value={config?.default || null}
          onClear={async () => { await ai.setGlobalDefault({ backend: "", providerId: "", model: "" }); await load(); }}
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
  stage, providers, models, value, onClear,
}: {
  stage: string;
  providers: Provider[];
  models: Record<string, ModelInfo[]>;
  value: { backend: string; providerId: string; toolId: string; model: string } | null;
  onClear: () => void;
}) {
  const [pid, setPid] = useState(value?.providerId || "");
  const [model, setModel] = useState(value?.model || "");
  const rows = models[pid] || [];
  const starred = rows.filter((m) => m.starred);
  const options = [
    ...starred.map((m) => [m.id, "★ " + m.id] as [string, string]),
    ...rows.filter((m) => !m.starred).map((m) => [m.id, m.id] as [string, string]),
  ] as [string, string][];
  return (
    <div className="row wrap stageRow" data-stage={stage}>
      <label className="stageLabel">{STAGE_LABELS[stage] || stage}</label>
      <Select
        label=""
        value={pid}
        options={[["", "— stage default —"] as [string, string], ...providers.map((p) => [p.id, p.name] as [string, string])]}
        set={(v) => setPid(v)}
      />
      <Select
        label=""
        value={model}
        options={[["", "— model —"] as [string, string], ...options]}
        set={(v) => setModel(v)}
      />
      <span className="grow" />
      <B
        className="bordered"
        disabled={!pid || !model}
        onClick={async () => {
          await ai.setStageDefault(stage, { backend: "provider", providerId: pid, model });
          notice(`Default for ${STAGE_LABELS[stage] || stage} set`);
        }}
      >
        <WandSparkles size={14} /> Set
      </B>
      {value && (
        <B tip="Clear stage default" onClick={onClear}><Trash2 size={14} /></B>
      )}
    </div>
  );
}

function GlobalDefault({
  providers, models, value, onClear,
}: {
  providers: Provider[];
  models: Record<string, ModelInfo[]>;
  value: { backend: string; providerId: string; toolId: string; model: string } | null;
  onClear: () => void;
}) {
  const [pid, setPid] = useState(value?.providerId || "");
  const [model, setModel] = useState(value?.model || "");
  const rows = models[pid] || [];
  const starred = rows.filter((m) => m.starred);
  const options = [
    ...starred.map((m) => [m.id, "★ " + m.id] as [string, string]),
    ...rows.filter((m) => !m.starred).map((m) => [m.id, m.id] as [string, string]),
  ] as [string, string][];
  return (
    <div className="row wrap stageRow globalRow">
      <label className="stageLabel"><MessageSquareWarning size={12} /> Global default</label>
      <Select
        label=""
        value={pid}
        options={[["", "— none —"] as [string, string], ...providers.map((p) => [p.id, p.name] as [string, string])]}
        set={(v) => setPid(v)}
      />
      <Select
        label=""
        value={model}
        options={[["", "— model —"] as [string, string], ...options]}
        set={(v) => setModel(v)}
      />
      <span className="grow" />
      <B
        className="bordered"
        disabled={!pid || !model}
        onClick={async () => {
          await ai.setGlobalDefault({ backend: "provider", providerId: pid, model });
          notice("Global default set");
        }}
      >
        Set global
      </B>
      {value && <B tip="Clear global default" onClick={onClear}><Trash2 size={14} /></B>}
    </div>
  );
}
