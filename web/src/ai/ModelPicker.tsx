/** Compact AI backend + model selector (REQ AI-3/AI-4/AI-5 surfaces).
 *
 * Uses Radix Popover for collision-aware positioning (never clips off the right
 * or bottom of the viewport). Supports unified search across all enabled API
 * providers AND external CLI tools, starred pinning, provider default selection,
 * and fast paging for large catalogs (800+ OpenCode models).
 */
import { useEffect, useMemo, useState } from "react";
import { Popover } from "radix-ui";
import {
  ChevronDown, Search, Star, Settings2, WandSparkles, Cpu, Terminal,
  RefreshCw, X,
} from "lucide-react";
import { B, notice } from "../ui";
import { ai, STAGE_LABELS, type AiConfig, type BackendChoice, type ToolModelInfo } from "./aiApi";

export type { BackendChoice };

const NONE: BackendChoice = { providerId: "", toolId: "", model: "" };
const GROUP_CAP = 50;

export function useAiConfig() {
  const [config, setConfig] = useState<AiConfig | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    ai.config()
      .then((c) => active && setConfig(c))
      .catch((e) => active && setError(String(e?.message || e)));
    return () => { active = false; };
  }, []);
  return {
    config,
    error,
    reload: () => ai.config().then(setConfig).catch((e) => setError(String(e?.message || e))),
  };
}

export function ModelPicker({
  stage,
  value,
  onChange,
  onManage,
  compact = false,
}: {
  stage: string;
  value: BackendChoice;
  onChange: (v: BackendChoice) => void;
  onManage?: () => void;
  compact?: boolean;
}) {
  const { config, error, reload } = useAiConfig();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [expanded, setExpanded] = useState<string>("");
  const [refreshing, setRefreshing] = useState(false);

  // Default to the stage's configured backend whenever nothing is chosen
  useEffect(() => {
    if (!config || value.providerId || value.toolId) return;
    const stageDefault = config.stages.find((s) => s.id === stage)?.default;
    const d = stageDefault || config.default;
    if (d && (d.providerId || d.toolId)) {
      onChange({ providerId: d.providerId || "", toolId: d.toolId || "", model: d.model || "" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, stage]);

  // Keep the active backend expanded when opening the popup
  useEffect(() => {
    if (open) {
      setExpanded(value.providerId ? `p:${value.providerId}` : value.toolId ? `t:${value.toolId}` : "");
    }
  }, [open, value.providerId, value.toolId]);

  const label = useMemo(() => {
    if (!config) return "";
    const p = config.providers.find((x) => x.id === value.providerId);
    if (p) return `${p.name} · ${value.model || "default"}`;
    const t = (config.tools || []).find((x) => x.id === value.toolId);
    if (t) return `${t.name} · ${value.model || "default"}`;
    return "";
  }, [config, value]);

  const providers = useMemo(() => (config?.providers || []).filter((p) => p.enabled), [config]);
  const toolsList = useMemo(() => (config?.tools || []).filter((t) => t.enabled), [config]);
  const needle = q.trim().toLowerCase();

  const matchesModel = (m: ToolModelInfo) =>
    !needle ||
    m.id.toLowerCase().includes(needle) ||
    (m.label || "").toLowerCase().includes(needle) ||
    (m.provider || "").toLowerCase().includes(needle);

  const starredEntries = useMemo(() => {
    if (!config || needle) return [];
    const items: { key: string; backend: "provider" | "tool"; id: string; name: string; model: ToolModelInfo }[] = [];
    for (const p of providers) {
      for (const m of config.models[p.id] || []) {
        if (m.starred) items.push({ key: `p:${p.id}:${m.id}`, backend: "provider", id: p.id, name: p.name, model: m });
      }
    }
    for (const t of toolsList) {
      for (const m of (config.toolModels || {})[t.id] || []) {
        if (m.starred) items.push({ key: `t:${t.id}:${m.id}`, backend: "tool", id: t.id, name: t.name, model: m });
      }
    }
    return items;
  }, [config, needle, providers, toolsList]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await reload();
    } finally {
      setRefreshing(false);
    }
  }

  function pick(choice: BackendChoice) {
    onChange(choice);
    setOpen(false);
    setQ("");
  }

  if (error && !config) {
    return (
      <B className="bordered" onClick={() => { notice(error); void reload(); }}>
        <WandSparkles /> Reconnect AI
      </B>
    );
  }
  if (!providers.length && !toolsList.length) {
    return (
      <B className="bordered" onClick={onManage ? () => onManage() : () => notice("Add a provider or tool in AI settings first.")}>
        <Settings2 /> {compact ? "" : "Configure AI"}
      </B>
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={"btn bordered modelTrigger" + (label ? "" : " ghost")}
          title={label || "Select provider, tool, and model"}
          aria-label={label || "Select AI model"}
        >
          {value.toolId ? <Terminal size={14} className="accent" /> : <Cpu size={14} />}
          {compact ? "" : <span className="truncate">{label || ("Default · " + (STAGE_LABELS[stage] || stage))}</span>}
          <ChevronDown size={14} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          collisionPadding={12}
          sideOffset={6}
          className="popup modelPopup"
          aria-label="Model picker"
          onOpenAutoFocus={(e) => {
            // allow the search input's autoFocus to handle focus cleanly
            e.preventDefault();
          }}
        >
          <div className="row" style={{ gap: 6 }}>
            <div className="searchBox grow">
              <Search size={13} className="muted" />
              <input
                autoFocus
                placeholder="Search all providers & tools…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search models"
              />
              {q && (
                <button type="button" className="iconClear" aria-label="Clear search" onClick={() => setQ("")}>
                  <X size={12} />
                </button>
              )}
            </div>
            {onManage && (
              <B tip="Manage providers & tools" onClick={() => { setOpen(false); onManage(); }}>
                <Settings2 size={14} />
              </B>
            )}
          </div>

          <div className="modelPopupList scroll">
            {starredEntries.length > 0 && (
              <div className="stack" style={{ gap: 2 }}>
                <div className="pickerGroupLabel">Starred</div>
                {starredEntries.map((item) => (
                  <button
                    type="button"
                    key={item.key}
                    className={
                      "modelRow " +
                      (value.model === item.model.id && (item.backend === "tool" ? value.toolId === item.id : value.providerId === item.id)
                        ? "selected"
                        : "")
                    }
                    onClick={() =>
                      pick(
                        item.backend === "tool"
                          ? { providerId: "", toolId: item.id, model: item.model.id }
                          : { providerId: item.id, toolId: "", model: item.model.id },
                      )
                    }
                  >
                    <Star size={12} className="starred" />
                    <span className="truncate">{item.model.label || item.model.id}</span>
                    <small>{item.name}</small>
                  </button>
                ))}
              </div>
            )}

            {providers.length > 0 && (
              <div className="pickerGroupLabel">API providers</div>
            )}
            {providers.map((p) => {
              const allRows = config?.models[p.id] || [];
              const rows = allRows.filter(matchesModel);
              const isOpen = !!needle ? rows.length > 0 : expanded === `p:${p.id}`;
              if (needle && !rows.length && !p.name.toLowerCase().includes(needle)) return null;
              return (
                <div key={p.id} className="stack" style={{ gap: 2 }}>
                  <button
                    type="button"
                    className={"providerHead " + (value.providerId === p.id ? "selected" : "")}
                    onClick={() => setExpanded(expanded === `p:${p.id}` ? "" : `p:${p.id}`)}
                  >
                    <Cpu size={12} />
                    <span className="truncate grow">{p.name}</span>
                    <small>{needle ? `${rows.length}/${allRows.length}` : allRows.length}</small>
                  </button>
                  {isOpen && (
                    rows.length ? (
                      <>
                        {rows.slice(0, GROUP_CAP).map((m) => (
                          <button
                            type="button"
                            key={m.id}
                            className={"modelRow " + (value.providerId === p.id && value.model === m.id ? "selected" : "")}
                            onClick={() => pick({ providerId: p.id, toolId: "", model: m.id })}
                          >
                            {m.starred ? <Star size={12} className="starred" /> : <Star size={12} className="dim" />}
                            <span className="truncate">{m.id}</span>
                            <small>{m.source}</small>
                          </button>
                        ))}
                        {rows.length > GROUP_CAP && (
                          <small className="muted" style={{ padding: "3px 14px" }}>
                            Showing first {GROUP_CAP} of {rows.length} — keep typing to narrow
                          </small>
                        )}
                      </>
                    ) : (
                      <small className="muted" style={{ padding: "4px 12px" }}>
                        No models yet — refresh in AI settings
                      </small>
                    )
                  )}
                </div>
              );
            })}

            {toolsList.length > 0 && (
              <div className="pickerGroupLabel">External AI tools</div>
            )}
            {toolsList.map((t) => {
              const allRows = ((config?.toolModels || {})[t.id] || []).filter((m) => !m.hidden || m.starred || !!needle);
              const rows = allRows.filter(matchesModel);
              const isOpen = !!needle ? rows.length > 0 : expanded === `t:${t.id}`;
              if (needle && !rows.length && !t.name.toLowerCase().includes(needle) && !t.kind.toLowerCase().includes(needle)) return null;
              return (
                <div key={t.id} className="stack" style={{ gap: 2 }}>
                  <button
                    type="button"
                    className={"providerHead " + (value.toolId === t.id ? "selected" : "")}
                    onClick={() => setExpanded(expanded === `t:${t.id}` ? "" : `t:${t.id}`)}
                  >
                    <Terminal size={12} />
                    <span className="truncate grow">{t.name}</span>
                    <small>{needle ? `${rows.length}/${allRows.length}` : allRows.length}</small>
                  </button>
                  {isOpen && (
                    <>
                      {!needle && (
                        <button
                          type="button"
                          className={"modelRow " + (value.toolId === t.id && !value.model ? "selected" : "")}
                          onClick={() => pick({ providerId: "", toolId: t.id, model: "" })}
                        >
                          <span className="muted">Use tool default model</span>
                        </button>
                      )}
                      {rows.slice(0, GROUP_CAP).map((m) => (
                        <button
                          type="button"
                          key={m.id}
                          className={"modelRow " + (value.toolId === t.id && value.model === m.id ? "selected" : "")}
                          onClick={() => pick({ providerId: "", toolId: t.id, model: m.id })}
                        >
                          {m.starred ? <Star size={12} className="starred" /> : <Star size={12} className="dim" />}
                          <span className="truncate" title={m.id}>{m.label || m.id}</span>
                          <small>{m.provider || m.source}</small>
                        </button>
                      ))}
                      {rows.length > GROUP_CAP && (
                        <small className="muted" style={{ padding: "3px 14px" }}>
                          Showing first {GROUP_CAP} of {rows.length} — type to filter
                        </small>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <div className="row" style={{ gap: 6, borderTop: "1px solid var(--line)", paddingTop: 6 }}>
            <B className="bordered" disabled={refreshing} onClick={handleRefresh}>
              <RefreshCw size={13} className={refreshing ? "spin" : ""} /> Refresh
            </B>
            <span className="grow" />
            <B className="bordered" onClick={() => pick(NONE)}>
              Use default
            </B>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
