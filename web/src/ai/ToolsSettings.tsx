/** External coding-agent tool settings UI (REQ EXT-2, Phase 5).

One place to configure the installed CLIs (claude code, codex, opencode,
gemini, antigravity, or a custom command): path, extra args, model flag,
timeout, notes. Test runs one tiny prompt through the tool (REQ EXT-2).
The model manager is the same surface providers have (REQ EXT-4).
Stage defaults with tool backends are set in AI settings.
*/
import { useEffect, useMemo, useState } from "react";
import {
  Plug, Plus, RefreshCw, Star, Trash2, Save, WandSparkles,
  CheckCheck, Pencil, Terminal, Clock,
} from "lucide-react";
import { B, Input, Area, Check, Modal, Select, notice, F } from "../ui";
import {
  tools, errText, TOOL_KIND_LABELS,
  type ExternalTool, type ToolKind, type ToolModelInfo,
} from "./toolsApi";

type Draft = {
  name: string;
  kind: ToolKind;
  path: string;
  args: string;
  template: string;
  modelFlag: string;
  timeoutSec: string;
  notes: string;
};

const EMPTY: Draft = {
  name: "", kind: "claude", path: "claude", args: "", template: "",
  modelFlag: "--model", timeoutSec: "600", notes: "",
};

/** Kinds payload from the backend (subset the UI needs). */
type KindInfo = { label: string; exe: string; modelFlag: string; listModels?: boolean };

export function ToolsSettings({ close }: { close: () => void }) {
  const [rows, setRows] = useState<ExternalTool[]>([]);
  const [kinds, setKinds] = useState<Record<string, KindInfo>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editId, setEditId] = useState<string>("");
  const [sel, setSel] = useState<string>("");
  const [q, setQ] = useState("");
  const [newModel, setNewModel] = useState("");
  const [modelRows, setModelRows] = useState<Record<string, ToolModelInfo[]>>({});

  async function load(selId = sel) {
    try {
      const r = await tools.list();
      setRows(r.tools);
      setKinds(r.kinds);
      setError("");
      if (selId) {
        const m = await tools.models(selId).catch(() => []);
        setModelRows((prev) => ({ ...prev, [selId]: m }));
      }
    } catch (e) {
      setError(errText(e));
    }
  }
  useEffect(() => { load(""); }, []);

  const models = useMemo(() => {
    let list = modelRows[sel] || [];
    if (q) list = list.filter((m) => m.id.toLowerCase().includes(q.toLowerCase()));
    return list;
  }, [modelRows, sel, q]);

  async function add(d: Draft) {
    if (!d.path.trim()) {
      notice("Executable path is required");
      return;
    }
    setBusy(true);
    try {
      const created = await tools.add({
        name: d.name, kind: d.kind, path: d.path.trim(), args: d.args,
        template: d.template, modelFlag: d.modelFlag,
        timeoutSec: parseInt(d.timeoutSec || "600", 10) || 600,
        notes: d.notes || "",
      });
      notice("Tool added: " + created.name);
      setDraft(null);
      setSel(created.id);
      await load(created.id); // fetch the new tool's models right away
    } catch (e) { notice(errText(e)); } finally { setBusy(false); }
  }
  async function saveEdit(d: Draft) {
    setBusy(true);
    try {
      await tools.update(editId, {
        name: d.name, kind: d.kind, path: d.path.trim(), args: d.args,
        template: d.template, modelFlag: d.modelFlag,
        timeoutSec: parseInt(d.timeoutSec || "600", 10) || 600,
        notes: d.notes || "",
      });
      notice("Tool updated");
      setDraft(null); setEditId("");
      await load();
    } catch (e) { notice(errText(e)); } finally { setBusy(false); }
  }
  async function test(id: string) {
    notice("Testing tool…");
    try {
      const r = await tools.test(id);
      notice(r.ok
        ? `Connected in ${r.latencyMs ?? "?"} ms${r.model ? " · " + r.model : ""}`
        : "Test failed: " + r.message);
    } catch (e) { notice(errText(e)); }
  }
  async function refreshModelsOf(id: string) {
    setBusy(true);
    try {
      const r = await tools.refreshModels(id);
      notice(`Fetched ${r.fetched} models (${r.models.length} total)`);
      setModelRows((prev) => ({ ...prev, [id]: r.models }));
      await load(id);
    } catch (e) { notice(errText(e)); } finally { setBusy(false); }
  }
  async function pickModels(id: string) {
    setSel(id);
    const m = await tools.models(id).catch(() => []);
    setModelRows((prev) => ({ ...prev, [id]: m }));
  }

  const selTool = rows.find((t) => t.id === sel);
  const canListModels = !!kinds?.[selTool?.kind || ""]?.listModels;

  return (
    <Modal wide title="External AI tools" close={close}>
      <div className="stack">
        <p className="muted">
          Installed coding-agent CLIs run as an alternative to API providers — everywhere the
          studio uses AI you can route the request through a configured tool instead. The
          prompt goes in, the reply comes back through the same validate → preview → diff →
          apply loop; nothing is applied silently. Tools run in a throwaway folder with a
          minimal environment, so they never touch app data.
        </p>

        {/* ---------------- tools ---------------- */}
        <div className="sectionHead">
          <h3>Tools</h3>
          <span className="grow" />
          <B className="primary" onClick={() => { setDraft({ ...EMPTY }); setEditId(""); }}>
            <Plus /> Add tool
          </B>
        </div>

        {draft && (
          <ToolForm
            key={editId || "new"} // fresh form state per edit target
            draft={draft}
            kinds={kinds}
            editing={!!editId}
            busy={busy}
            onCancel={() => { setDraft(null); setEditId(""); }}
            onSave={(d) => (editId ? saveEdit(d) : add(d))}
          />
        )}

        {!rows.length && !draft && (
          <p className="muted">
            No tools configured. Add one above — the executable must already be installed and
            logged in (for example <code>claude</code>, <code>codex</code>, <code>opencode</code>,
            <code>gemini</code>, or <code>agy</code>).
          </p>
        )}
        {rows.map((t) => (
          <div key={t.id} className={"providerCard " + (t.enabled ? "" : "off")}>
            <div className="row wrap">
              <Terminal size={14} />
              <strong>{t.name}</strong>
              <small className="muted">{TOOL_KIND_LABELS[t.kind] || t.kind}</small>
              <small className="muted">{t.path}</small>
              <span className="grow" />
              <Check value={t.enabled} set={(v) => tools.update(t.id, { enabled: v }).then(() => load()).catch((e) => notice(errText(e)))} label="Enabled" />
              <B tip="Test invocation" onClick={() => test(t.id)}><Plug /> Test</B>
              <B tip={kinds?.[t.kind]?.listModels ? "Fetch models from the tool" : "Fetch models (manual ids still work)"} onClick={() => refreshModelsOf(t.id)}><RefreshCw /> Models</B>
              <B tip="Edit" onClick={() => {
                setEditId(t.id);
                setDraft({
                  name: t.name, kind: t.kind, path: t.path, args: t.args || "",
                  template: t.template || "", modelFlag: t.modelFlag || "",
                  timeoutSec: String(t.timeoutSec || 600), notes: t.notes || "",
                });
              }}><Pencil /></B>
              <B tip="Delete tool" onClick={async () => {
                if (!confirm(`Remove tool ${t.name}? Its models and stage defaults are cleared.`)) return;
                try {
                  await tools.remove(t.id); notice("Tool removed"); await load();
                } catch (e) { notice(errText(e)); }
              }}><Trash2 /></B>
            </div>
            <div className="row wrap">
              <small className="muted"><Clock size={12} /> {t.timeoutSec}s timeout{t.models ? ` · ${t.models} models` : ""}{sel === t.id ? " · managing below" : ""}</small>
              <span className="grow" />
              <B className="bordered" onClick={() => pickModels(t.id)}>Manage models</B>
            </div>
          </div>
        ))}

        {/* ---------------- model manager (REQ EXT-4) ---------------- */}
        {sel && selTool && (
          <>
            <hr />
            <div className="sectionHead">
              <h3>Models · {selTool.name}</h3>
              <span className="grow" />
              <B tip={canListModels ? "Fetch models from the tool" : "This tool has no listing command"} onClick={() => refreshModelsOf(sel)}><RefreshCw /> Refresh</B>
            </div>
            <div className="row wrap">
              <F label="Search models">
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="sonnet, gpt, opus…" />
              </F>
              <F label="Add model manually">
                <div className="row">
                  <input value={newModel} onChange={(e) => setNewModel(e.target.value)} placeholder="model id" />
                  <B disabled={!newModel.trim()} onClick={async () => {
                    try {
                      await tools.addModel(sel, newModel.trim());
                      setNewModel(""); await pickModels(sel);
                    } catch (e) { notice(errText(e)); }
                  }}><Plus /> Add</B>
                </div>
              </F>
            </div>
            <div className="modelList scroll">
              {models.map((m) => (
                <div key={m.id} className="row modelRow">
                  <B tip={m.starred ? "Unstar" : "Star — pinned to top of every list"} onClick={async () => {
                    try {
                      await tools.starModel(sel, m.id); await pickModels(sel);
                    } catch (e) { notice(errText(e)); }
                  }}>
                    <Star className={m.starred ? "starred" : "dim"} size={14} />
                  </B>
                  <code>{m.id}</code>
                  <small className="muted">{m.source}</small>
                  <span className="grow" />
                  <B tip="Remove model" onClick={async () => {
                    try {
                      await tools.deleteModel(sel, m.id); await pickModels(sel);
                    } catch (e) { notice(errText(e)); }
                  }}><Trash2 size={14} /></B>
                </div>
              ))}
              {!models.length && (
                <p className="muted">
                  No models yet. {canListModels
                    ? "Refresh to fetch the tool's list, "
                    : "This tool has no model listing command — add ids manually, "}
                  or leave empty to use the tool's own default model.
                </p>
              )}
            </div>
          </>
        )}

        <hr />
        <p className="muted">
          <WandSparkles size={12} /> Stage defaults that route through tools are set in{" "}
          <strong>AI providers &amp; models</strong> — each stage picks provider or tool.
        </p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row end">
          <B className="primary" onClick={close}><CheckCheck /> Done</B>
        </div>
      </div>
    </Modal>
  );
}

function ToolForm({
  draft, kinds, editing, busy, onSave, onCancel,
}: {
  draft: Draft;
  kinds: Record<string, KindInfo>;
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
          label="Tool type"
          value={d.kind}
          options={(Object.keys(kinds || {}) as ToolKind[]).map((k) => [k, TOOL_KIND_LABELS[k] || k])}
          set={(kind) => {
            const exe = (kinds || {})[kind]?.exe || "";
            const mf = (kinds || {})[kind]?.modelFlag || "--model";
            set({ ...d, kind, path: d.path || exe, modelFlag: mf });
          }}
        />
        <Input label="Name" value={d.name} set={(name) => set({ ...d, name })} placeholder="My Claude Code" />
      </div>
      <Input
        label="Executable path (or command name on PATH)"
        value={d.path}
        set={(path) => set({ ...d, path })}
        placeholder={preset?.exe || "claude"}
      />
      <div className="row wrap">
        <Input label="Model flag" value={d.modelFlag} set={(modelFlag) => set({ ...d, modelFlag })} placeholder="--model" />
        <Input label="Timeout (seconds)" value={d.timeoutSec} set={(timeoutSec) => set({ ...d, timeoutSec })} placeholder="600" />
      </div>
      <Input
        label="Extra arguments (optional)"
        value={d.args}
        set={(args) => set({ ...d, args })}
        placeholder="--flag value"
      />
      <Input
        label="Full command template (custom tools, optional)"
        value={d.template}
        set={(template) => set({ ...d, template })}
        placeholder="mytool --prompt {prompt}"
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
