/** External coding-agent tool settings UI (REQ EXT-2, Phase 5).
 *
 * Scans the machine for installed CLIs (OpenCode, Codex CLI, Antigravity,
 * Claude Code, Gemini CLI), supports one-click auto-setup/repair, inline test
 * status & latency, searchable model manager with provider filter chips, star
 * pinning, hidden-model toggle, and per-model live tests.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Plug, Plus, RefreshCw, Star, Trash2, Save, WandSparkles,
  CheckCheck, Pencil, Terminal, Clock, Search, AlertCircle,
  CheckCircle2, Sparkles, LoaderCircle, Wrench, Zap, X,
} from "lucide-react";
import { B, Input, Area, Check, Modal, Select, Tip, notice, F } from "../ui";
import {
  tools, errText, TOOL_KIND_LABELS,
  type ExternalTool, type DetectedTool, type ToolKind, type ToolModelInfo,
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

type KindInfo = { label: string; exe: string; modelFlag: string; listModels?: boolean };

const PAGE_STEP = 80;

function providerOf(m: ToolModelInfo): string {
  if (m.provider) return m.provider;
  return m.id.includes("/") ? m.id.split("/", 1)[0] : "";
}

function defaultPathFor(kind: ToolKind, detected: DetectedTool[], kinds: Record<string, KindInfo>): string {
  const hit = detected.find((d) => d.kind === kind && d.installed && d.path);
  return hit?.path || kinds?.[kind]?.exe || "";
}

export function ToolsSettings({
  close,
  onOpenAi,
}: {
  close: () => void;
  onOpenAi?: () => void;
}) {
  const [rows, setRows] = useState<ExternalTool[]>([]);
  const [detected, setDetected] = useState<DetectedTool[]>([]);
  const [kinds, setKinds] = useState<Record<string, KindInfo>>({});
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [settingUp, setSettingUp] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [testingId, setTestingId] = useState("");
  const [testingModel, setTestingModel] = useState("");
  const [refreshingId, setRefreshingId] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editId, setEditId] = useState<string>("");
  const [sel, setSel] = useState<string>("");
  const [q, setQ] = useState("");
  const [providerFilter, setProviderFilter] = useState("");
  const [starredOnly, setStarredOnly] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [limit, setLimit] = useState(PAGE_STEP);
  const [newModel, setNewModel] = useState("");
  const [modelRows, setModelRows] = useState<Record<string, ToolModelInfo[]>>({});
  const modelsSectionRef = useRef<HTMLDivElement | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string; model: string; latencyMs?: number | null }>>({});

  async function load(selId = sel, alsoDetect = false) {
    try {
      const r = await tools.list();
      setRows(r.tools);
      setKinds(r.kinds);
      setError("");
      setLoading(false);
      // seed lastTest results from persisted tool records
      setTestResults((prev) => {
        const next = { ...prev };
        for (const t of r.tools) {
          if (t.lastTest && !next[t.id]) {
            next[t.id] = t.lastTest;
          }
        }
        return next;
      });
      const activeSel = selId && r.tools.some((t) => t.id === selId) ? selId : "";
      if (selId && !activeSel) setSel("");
      if (activeSel) {
        tools.models(activeSel).catch(() => []).then((m) => {
          setModelRows((prev) => ({ ...prev, [activeSel]: m }));
        });
      }
      if (alsoDetect) {
        setScanning(true);
        tools.detect()
          .then((det) => {
            setDetected(det.detected);
            setKinds(det.kinds);
          })
          .catch(() => null)
          .finally(() => setScanning(false));
      }
    } catch (e) {
      setError(errText(e));
      setLoading(false);
    }
  }

  useEffect(() => {
    void load("", true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function rescan() {
    setScanning(true);
    try {
      const d = await tools.detect();
      setDetected(d.detected);
      setKinds(d.kinds);
      const count = d.detected.filter((x) => x.installed).length;
      notice(`Detected ${count} installed CLI tool${count === 1 ? "" : "s"}`);
    } catch (e) {
      setError(errText(e));
    } finally {
      setScanning(false);
    }
  }

  async function runAutoSetup(targetKinds?: string[]) {
    setSettingUp(true);
    setError("");
    try {
      const r = await tools.autoSetup({ kinds: targetKinds, refreshModels: true });
      setRows(r.tools);
      setDetected(r.detected);
      const parts: string[] = [];
      if (r.configured.length) parts.push(`${r.configured.length} added`);
      if (r.updated.length) parts.push(`${r.updated.length} repaired`);
      const fetchedTotal = Object.values(r.modelsFetched).reduce((a, b) => a + b, 0);
      if (fetchedTotal) parts.push(`${fetchedTotal} models synced`);
      notice(parts.length ? `Auto-setup complete: ${parts.join(" · ")}` : "All detected tools are already configured");
      const errEntries = Object.values(r.errors || {});
      if (errEntries.length) setError("Some model lists could not be refreshed: " + errEntries.join(" · "));
      // auto-select the first newly configured or existing tool
      const pick = r.configured[0]?.id || r.updated[0]?.id || sel || r.tools[0]?.id || "";
      if (pick) {
        setSel(pick);
        const m = await tools.models(pick).catch(() => []);
        setModelRows((prev) => ({ ...prev, [pick]: m }));
      }
    } catch (e) {
      setError(errText(e));
    } finally {
      setSettingUp(false);
    }
  }

  function startNewDraft(kind: ToolKind = "opencode") {
    const preset = kinds?.[kind];
    setEditId("");
    setDraft({
      name: preset?.label || "",
      kind,
      path: defaultPathFor(kind, detected, kinds),
      args: kind === "codex" ? "-c model_reasoning_effort=low" : "",
      template: "",
      modelFlag: preset?.modelFlag || "--model",
      timeoutSec: "240",
      notes: "",
    });
  }

  async function add(d: Draft) {
    if (!d.path.trim() && !d.template.trim()) {
      notice("Executable path (or custom command template) is required");
      return;
    }
    setBusy(true);
    try {
      const created = await tools.add({
        name: d.name, kind: d.kind, path: d.path.trim(), args: d.args,
        template: d.template, modelFlag: d.modelFlag,
        timeoutSec: parseInt(d.timeoutSec || "240", 10) || 240,
        notes: d.notes || "",
      });
      notice("Tool added: " + created.name);
      setDraft(null);
      setSel(created.id);
      resetModelFilters();
      // auto-fetch models for listable tools
      if (kinds?.[created.kind]?.listModels) {
        const mr = await tools.refreshModels(created.id).catch(() => null);
        if (mr) {
          setModelRows((prev) => ({ ...prev, [created.id]: mr.models }));
          if (mr.fetched) notice(`Fetched ${mr.fetched} models for ${created.name}`);
        }
      }
      await load(created.id, true);
    } catch (e) { notice(errText(e)); } finally { setBusy(false); }
  }

  async function saveEdit(d: Draft) {
    setBusy(true);
    try {
      await tools.update(editId, {
        name: d.name, kind: d.kind, path: d.path.trim(), args: d.args,
        template: d.template, modelFlag: d.modelFlag,
        timeoutSec: parseInt(d.timeoutSec || "240", 10) || 240,
        notes: d.notes || "",
      });
      notice("Tool updated");
      setDraft(null); setEditId("");
      await load(sel, true);
    } catch (e) { notice(errText(e)); } finally { setBusy(false); }
  }

  async function test(id: string, model = "") {
    setTestingId(id);
    setTestingModel(model);
    try {
      const r = await tools.test(id, model);
      setTestResults((prev) => ({ ...prev, [id]: r }));
      notice(r.ok
        ? `Connected in ${r.latencyMs ?? "?"} ms${r.model ? " · " + r.model : ""}`
        : "Test failed: " + r.message);
    } catch (e) {
      const msg = errText(e);
      setTestResults((prev) => ({ ...prev, [id]: { ok: false, message: msg, model } }));
      notice("Test failed: " + msg);
    } finally {
      setTestingId("");
      setTestingModel("");
    }
  }

  async function refreshModelsOf(id: string) {
    setRefreshingId(id);
    setSel(id);
    resetModelFilters();
    try {
      const r = await tools.refreshModels(id);
      setModelRows((prev) => ({ ...prev, [id]: r.models }));
      const toolName = rows.find((t) => t.id === id)?.name || "tool";
      if (r.fetched > 0) {
        notice(`Fetched ${r.fetched} models for ${toolName} (${r.models.length} total)`);
      } else {
        notice(`No models returned by ${toolName}. You can add model IDs manually below.`);
      }
      await load(id);
    } catch (e) {
      notice("Model refresh failed: " + errText(e));
    } finally {
      setRefreshingId("");
    }
  }

  function resetModelFilters() {
    setQ("");
    setProviderFilter("");
    setStarredOnly(false);
    setShowHidden(false);
    setLimit(PAGE_STEP);
  }

  async function pickModels(id: string) {
    setSel(id);
    resetModelFilters();
    const m = await tools.models(id).catch(() => []);
    setModelRows((prev) => ({ ...prev, [id]: m }));
    requestAnimationFrame(() => {
      modelsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function addManualModel() {
    const mid = newModel.trim();
    if (!sel || !mid) return;
    try {
      await tools.addModel(sel, mid);
      setNewModel("");
      const m = await tools.models(sel).catch(() => []);
      setModelRows((prev) => ({ ...prev, [sel]: m }));
      await load(sel);
      notice("Added model " + mid);
    } catch (e) { notice(errText(e)); }
  }

  const selTool = rows.find((t) => t.id === sel);
  const canListModels = !!kinds?.[selTool?.kind || ""]?.listModels;
  const allSelModels = modelRows[sel] || [];
  const hiddenCount = useMemo(() => allSelModels.filter((m) => m.hidden).length, [allSelModels]);

  const providers = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of allSelModels) {
      if (m.hidden && !showHidden) continue;
      const p = providerOf(m);
      if (p) counts.set(p, (counts.get(p) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [allSelModels, showHidden]);

  const filteredModels = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return allSelModels.filter((m) => {
      if (m.hidden && !showHidden && !m.starred) return false;
      if (starredOnly && !m.starred) return false;
      if (providerFilter && providerOf(m) !== providerFilter) return false;
      if (!needle) return true;
      return (
        m.id.toLowerCase().includes(needle) ||
        (m.label || "").toLowerCase().includes(needle) ||
        (m.provider || "").toLowerCase().includes(needle) ||
        (m.description || "").toLowerCase().includes(needle)
      );
    });
  }, [allSelModels, q, providerFilter, starredOnly, showHidden]);

  const visibleModels = filteredModels.slice(0, limit);
  const installedUnconfigured = detected.filter((d) => d.installed && (!d.configured || d.needsRepair));

  return (
    <Modal wide title="External AI tools" close={close}>
      <div className="stack">
        <div className="row wrap">
          <p className="muted grow" style={{ margin: 0 }}>
            Local coding-agent CLIs run as alternatives to API providers. Prompts go in,
            replies return through validate → preview → diff → apply — never applied silently.
          </p>
          {onOpenAi && (
            <B className="bordered" onClick={onOpenAi}>
              <Sparkles size={14} /> Providers &amp; stage defaults
            </B>
          )}
        </div>

        {/* ---------------- auto-detected installed CLIs ---------------- */}
        <div className="aiDetectPanel stack">
          <div className="row wrap">
            <div className="row" style={{ gap: 6 }}>
              <Zap size={14} className="accent" />
              <strong>Detected on this computer</strong>
              <Tip>
                MotionStudio scans PATH and common install folders (including OpenCode native
                binaries, Codex WindowsApps, and Antigravity) without reading your credentials.
              </Tip>
            </div>
            <span className="grow" />
            <B className="bordered" disabled={scanning} onClick={rescan}>
              <RefreshCw size={14} className={scanning ? "spin" : ""} /> Re-scan
            </B>
            {installedUnconfigured.length > 0 && (
              <B className="primary" disabled={settingUp} onClick={() => runAutoSetup()}>
                {settingUp ? <LoaderCircle size={14} className="spin" /> : <WandSparkles size={14} />}
                {settingUp ? "Configuring…" : `Configure all (${installedUnconfigured.length})`}
              </B>
            )}
          </div>
          {!detected.length && scanning ? (
            <p className="muted" style={{ margin: 0 }}>Scanning installed CLI tools…</p>
          ) : (
            <div className="detectGrid">
              {detected.map((d) => (
                <div key={d.kind} className={"detectCard " + (d.installed ? "installed" : "missing")}>
                  <div className="stack" style={{ gap: 4 }}>
                    <strong className="truncate" title={d.label}>
                      {d.kind === "antigravity" ? "Antigravity" : d.label}
                    </strong>
                    <div>
                    {!d.installed ? (
                      <span className="statusBadge neutral">Not found</span>
                    ) : d.needsRepair ? (
                      <span className="statusBadge warn"><Wrench size={11} /> Needs repair</span>
                    ) : d.configured ? (
                      <span className="statusBadge ok"><CheckCircle2 size={11} /> Ready</span>
                    ) : (
                      <span className="statusBadge primary">Installed</span>
                    )}
                    </div>
                  </div>
                  <small className="muted truncate" title={d.path || d.authNote}>
                    {d.installed
                      ? `${d.version || "Detected"}${d.authDetected ? " · Login found" : ""}`
                      : d.authNote || "Install the CLI to enable"}
                  </small>
                  {d.installed && (
                    <div className="row wrap" style={{ gap: 6, marginTop: 2 }}>
                      {(!d.configured || d.needsRepair) ? (
                        <B
                          className={d.needsRepair ? "bordered" : "primary"}
                          disabled={settingUp}
                          onClick={() => runAutoSetup([d.kind])}
                        >
                          {d.needsRepair ? "Repair path" : "Auto-setup"}
                        </B>
                      ) : (
                        <>
                          <small className="muted grow">{d.modelCount} model{d.modelCount === 1 ? "" : "s"}</small>
                          <B className="bordered" onClick={() => pickModels(d.toolId)}>Models</B>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ---------------- configured tools ---------------- */}
        <div className="sectionHead">
          <h3>Configured tools ({rows.length})</h3>
          <span className="grow" />
          <B className="primary" onClick={() => startNewDraft(installedUnconfigured[0]?.kind || "opencode")}>
            <Plus /> Add tool
          </B>
        </div>

        {draft && (
          <ToolForm
            key={editId || "new"}
            draft={draft}
            kinds={kinds}
            detected={detected}
            editing={!!editId}
            busy={busy}
            onCancel={() => { setDraft(null); setEditId(""); }}
            onSave={(d) => (editId ? saveEdit(d) : add(d))}
          />
        )}

        {!loading && !rows.length && !draft && (
          <div className="emptyBox">
            <p style={{ margin: 0 }}>
              No tools configured yet. Click <strong>Configure all</strong> above to auto-configure
              every detected CLI and fetch its models, or click <strong>Add tool</strong> for a
              custom executable.
            </p>
          </div>
        )}

        {rows.map((t) => {
          const tr = testResults[t.id];
          const isTesting = testingId === t.id && !testingModel;
          const isRefreshing = refreshingId === t.id;
          return (
            <div key={t.id} className={"providerCard " + (t.enabled ? "" : "off") + (sel === t.id ? " activeCard" : "")}>
              <div className="row wrap">
                <Terminal size={14} className="accent" />
                <strong>{t.name}</strong>
                <span className="statusBadge neutral">{TOOL_KIND_LABELS[t.kind] || t.kind}</span>
                {tr && (
                  <span className={"statusBadge " + (tr.ok ? "ok" : "bad")} title={tr.message}>
                    {tr.ok ? <CheckCircle2 size={11} /> : <AlertCircle size={11} />}
                    {tr.ok ? `OK${tr.latencyMs ? ` · ${tr.latencyMs}ms` : ""}` : "Test failed"}
                  </span>
                )}
                <span className="grow" />
                <Check
                  value={t.enabled}
                  set={(v) => tools.update(t.id, { enabled: v }).then(() => load(sel)).catch((e) => notice(errText(e)))}
                  label="Enabled"
                />
                <B tip="Run a quick live connection test" disabled={isTesting} onClick={() => test(t.id)}>
                  {isTesting ? <LoaderCircle size={14} className="spin" /> : <Plug size={14} />}
                  {isTesting ? "Testing…" : "Test"}
                </B>
                <B
                  tip={kinds?.[t.kind]?.listModels ? "Fetch models from this tool" : "Manual model IDs only"}
                  disabled={isRefreshing}
                  onClick={() => refreshModelsOf(t.id)}
                >
                  <RefreshCw size={14} className={isRefreshing ? "spin" : ""} /> Models
                </B>
                <B tip="Edit tool settings" onClick={() => {
                  setEditId(t.id);
                  setDraft({
                    name: t.name, kind: t.kind, path: t.path, args: t.args || "",
                    template: t.template || "", modelFlag: t.modelFlag || "",
                    timeoutSec: String(t.timeoutSec || 240), notes: t.notes || "",
                  });
                }}><Pencil size={14} /></B>
                <B tip="Delete tool" onClick={async () => {
                  if (!confirm(`Remove tool ${t.name}? Its models and stage defaults are cleared.`)) return;
                  try {
                    await tools.remove(t.id);
                    if (sel === t.id) setSel("");
                    notice("Tool removed");
                    await load(sel === t.id ? "" : sel, true);
                  } catch (e) { notice(errText(e)); }
                }}><Trash2 size={14} /></B>
              </div>
              <div className="row wrap" style={{ gap: 10 }}>
                <code className="pathCode truncate grow" title={t.path}>{t.path}</code>
                <small className="muted iconMeta"><Clock size={12} /> {t.timeoutSec}s</small>
                <small className="muted iconMeta">{t.models} model{t.models === 1 ? "" : "s"}</small>
                <B className="bordered" onClick={() => pickModels(t.id)}>
                  {sel === t.id ? "Managing below" : "Manage models"}
                </B>
              </div>
              {tr && (
                <div className={"testBanner " + (tr.ok ? "ok" : "bad")}>
                  {tr.ok ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                  <span className="grow">
                    {tr.message}
                    {tr.model ? ` · model: ${tr.model}` : ""}
                    {tr.latencyMs ? ` · ${tr.latencyMs} ms` : ""}
                  </span>
                </div>
              )}
            </div>
          );
        })}

        {/* ---------------- model manager (REQ EXT-4) ---------------- */}
        {sel && selTool && (
          <div ref={modelsSectionRef} className="stack">
            <hr />
            <div className="sectionHead wrap">
              <h3>Models · {selTool.name}</h3>
              <small className="muted">
                {filteredModels.length === allSelModels.length
                  ? `${allSelModels.length} total`
                  : `${filteredModels.length} of ${allSelModels.length} shown`}
              </small>
              <span className="grow" />
              <Check value={starredOnly} set={setStarredOnly} label="Starred only" />
              {hiddenCount > 0 && (
                <Check value={showHidden} set={setShowHidden} label={`Hidden (${hiddenCount})`} />
              )}
              <B
                className="bordered"
                disabled={refreshingId === sel}
                tip={canListModels ? "Fetch latest models from the tool" : "This tool has no listing command"}
                onClick={() => refreshModelsOf(sel)}
              >
                <RefreshCw size={14} className={refreshingId === sel ? "spin" : ""} /> Refresh
              </B>
            </div>

            <div className="row wrap">
              <div className="searchBox grow">
                <Search size={14} className="muted" />
                <input
                  aria-label="Search tool models"
                  value={q}
                  onChange={(e) => { setQ(e.target.value); setLimit(PAGE_STEP); }}
                  placeholder="Search by model id, provider, label, or description…"
                />
                {q && (
                  <button type="button" className="iconClear" aria-label="Clear search" onClick={() => setQ("")}>
                    <X size={13} />
                  </button>
                )}
              </div>
              <div className="row" style={{ gap: 6 }}>
                <input
                  aria-label="Add model ID manually"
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

            {providers.length > 1 && (
              <div className="chipRow">
                <button
                  type="button"
                  className={"filterChip " + (!providerFilter ? "active" : "")}
                  onClick={() => { setProviderFilter(""); setLimit(PAGE_STEP); }}
                >
                  All providers ({allSelModels.filter((m) => showHidden || !m.hidden).length})
                </button>
                {providers.slice(0, 14).map(([prov, count]) => (
                  <button
                    type="button"
                    key={prov}
                    className={"filterChip " + (providerFilter === prov ? "active" : "")}
                    onClick={() => { setProviderFilter(providerFilter === prov ? "" : prov); setLimit(PAGE_STEP); }}
                  >
                    {prov} ({count})
                  </button>
                ))}
              </div>
            )}

            <div className="modelList scroll">
              {visibleModels.map((m) => {
                const isModelTesting = testingId === sel && testingModel === m.id;
                return (
                  <div key={m.id} className="row modelRow">
                    <B
                      tip={m.starred ? "Unstar" : "Star — pinned to top of every list"}
                      onClick={async () => {
                        try {
                          await tools.starModel(sel, m.id);
                          const list = await tools.models(sel).catch(() => []);
                          setModelRows((prev) => ({ ...prev, [sel]: list }));
                        } catch (e) { notice(errText(e)); }
                      }}
                    >
                      <Star className={m.starred ? "starred" : "dim"} size={14} />
                    </B>
                    <div className="modelInfo grow">
                      <div className="row" style={{ gap: 6 }}>
                        <code className="truncate">{m.id}</code>
                        {m.label && m.label !== m.id && (
                          <span className="muted modelLabelText truncate">{m.label}</span>
                        )}
                        {m.hidden && <span className="statusBadge neutral">hidden</span>}
                      </div>
                      {m.description && (
                        <small className="muted truncate">{m.description}</small>
                      )}
                    </div>
                    <small className="muted">{m.source}</small>
                    <B
                      tip={`Test ${m.id}`}
                      disabled={isModelTesting}
                      onClick={() => test(sel, m.id)}
                    >
                      {isModelTesting ? <LoaderCircle size={13} className="spin" /> : <Plug size={13} />}
                    </B>
                    <B
                      tip="Remove model"
                      onClick={async () => {
                        try {
                          await tools.deleteModel(sel, m.id);
                          const list = await tools.models(sel).catch(() => []);
                          setModelRows((prev) => ({ ...prev, [sel]: list }));
                          await load(sel);
                        } catch (e) { notice(errText(e)); }
                      }}
                    >
                      <Trash2 size={14} />
                    </B>
                  </div>
                );
              })}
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
                      ? "No models match your current search or filters."
                      : canListModels
                        ? "No models fetched yet. Click Refresh above to load available models, or add an ID manually."
                        : "This tool has no model listing command — add model IDs manually or leave empty to use its default."}
                  </p>
                  {(q || providerFilter || starredOnly) && (
                    <B className="bordered" onClick={resetModelFilters}>Clear filters</B>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        <hr />
        <p className="muted" style={{ margin: 0 }}>
          <WandSparkles size={12} /> Stage defaults that route through tools are set in{" "}
          {onOpenAi ? (
            <button type="button" className="inlineLink" onClick={onOpenAi}>
              AI providers &amp; models
            </button>
          ) : (
            <strong>AI providers &amp; models</strong>
          )}{" "}
          — each stage picks a provider or tool.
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
  draft, kinds, detected, editing, busy, onSave, onCancel,
}: {
  draft: Draft;
  kinds: Record<string, KindInfo>;
  detected: DetectedTool[];
  editing: boolean;
  busy: boolean;
  onSave: (d: Draft) => void;
  onCancel: () => void;
}) {
  const [d, set] = useState<Draft>(draft);
  const preset = kinds?.[d.kind];
  const detHit = detected.find((x) => x.kind === d.kind && x.installed);
  return (
    <div className="providerForm stack">
      <div className="row wrap">
        <Select
          label="Tool type"
          value={d.kind}
          options={(Object.keys(kinds || {}) as ToolKind[]).map((k) => [k, TOOL_KIND_LABELS[k] || k])}
          set={(kind) => {
            const nextPreset = kinds?.[kind];
            const nextPath = editing ? d.path : defaultPathFor(kind, detected, kinds);
            const nextName = !editing && (!d.name || d.name === preset?.label) ? (nextPreset?.label || "") : d.name;
            const nextArgs = !editing && kind === "codex" && !d.args ? "-c model_reasoning_effort=low" : d.args;
            set({
              ...d,
              kind,
              name: nextName,
              path: nextPath,
              args: nextArgs,
              modelFlag: nextPreset?.modelFlag || "--model",
            });
          }}
        />
        <Input label="Display name" value={d.name} set={(name) => set({ ...d, name })} placeholder={preset?.label || "My Tool"} />
      </div>
      <div className="row wrap" style={{ alignItems: "flex-end" }}>
        <div className="grow">
          <Input
            label="Executable path (or command name on PATH)"
            value={d.path}
            set={(path) => set({ ...d, path })}
            placeholder={detHit?.path || preset?.exe || "codex"}
          />
        </div>
        {detHit?.path && detHit.path !== d.path && (
          <B className="bordered" onClick={() => set({ ...d, path: detHit.path })}>
            Use detected
          </B>
        )}
      </div>
      <div className="row wrap">
        <F label={<span className="row" style={{ gap: 4 }}>Model flag <Tip>CLI flag inserted before the selected model ID (e.g. -m or --model).</Tip></span>}>
          <input value={d.modelFlag} onChange={(e) => set({ ...d, modelFlag: e.target.value })} placeholder="--model" />
        </F>
        <F label={<span className="row" style={{ gap: 4 }}>Timeout (seconds) <Tip>Maximum time allowed per generation call (15–7200 seconds).</Tip></span>}>
          <input type="number" min={15} max={7200} value={d.timeoutSec} onChange={(e) => set({ ...d, timeoutSec: e.target.value })} placeholder="240" />
        </F>
      </div>
      <Input
        label="Extra arguments (optional)"
        value={d.args}
        set={(args) => set({ ...d, args })}
        placeholder="--flag value"
      />
      {d.kind === "custom" && (
        <F label={<span className="row" style={{ gap: 4 }}>Full command template <Tip>Optional full command line. Use &#123;prompt&#125; to pass the prompt inline instead of via stdin.</Tip></span>}>
          <input value={d.template} onChange={(e) => set({ ...d, template: e.target.value })} placeholder="mytool --prompt {prompt}" />
        </F>
      )}
      <Area label="Notes (optional)" value={d.notes} set={(notes) => set({ ...d, notes })} rows={1} />
      <div className="row end">
        <small className="muted grow">{detHit ? `Detected: ${detHit.version || detHit.path}` : preset?.label}</small>
        <B onClick={onCancel}>Cancel</B>
        <B className="primary" disabled={busy} onClick={() => onSave(d)}><Save /> {editing ? "Save" : "Add"}</B>
      </div>
    </div>
  );
}
