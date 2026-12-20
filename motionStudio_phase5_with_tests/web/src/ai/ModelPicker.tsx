/** Compact AI backend + model selector (REQ AI-3/AI-4/AI-5 surfaces).

Starred models of the selected provider pin to the top of the list
(REQ AI-4). Opening the picker defaults to the stage's configured default;
any explicit choice overrides the stage default for that one call.
*/
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, Star, Settings2, WandSparkles, Cpu, Terminal } from "lucide-react";
import { B, notice } from "../ui";
import { ai, STAGE_LABELS, type AiConfig, type BackendChoice } from "./aiApi";

export type { BackendChoice };

const NONE: BackendChoice = { providerId: "", toolId: "", model: "" };

export function useAiConfig() {
  const [config, setConfig] = useState<AiConfig | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    ai.config().then((c) => active && setConfig(c)).catch((e) => active && setError(String(e?.message || e)));
    return () => { active = false; };
  }, []);
  return { config, error, reload: () => ai.config().then(setConfig).catch((e) => setError(String(e?.message || e))) };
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
  const rootRef = useRef<HTMLDivElement | null>(null);

  // close on outside click / Escape (the popup is small and non-modal)
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // default to the stage's configured backend whenever nothing is chosen
  useEffect(() => {
    if (!config || value.providerId || value.toolId) return;
    const stageDefault = config.stages.find((s) => s.id === stage)?.default;
    const d = stageDefault || config.default;
    if (d && (d.providerId || d.toolId) && d.model) {
      onChange({ providerId: d.providerId || "", toolId: d.toolId || "", model: d.model || "" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, stage]);

  const label = useMemo(() => {
    if (!config) return "";
    const p = config.providers.find((x) => x.id === value.providerId);
    if (p) return p.name + " · " + value.model;
    // Phase 5: tool backends render with their name and chosen model (REQ EXT-3)
    const t = (config.tools || []).find((x) => x.id === value.toolId);
    if (t) return t.name + (value.model ? " · " + value.model : " · default model");
    return "";
  }, [config, value]);

  const rows = useMemo(() => {
    if (!config || !value.providerId) return [];
    let list = config.models[value.providerId] || [];
    if (q) list = list.filter((m) => m.id.toLowerCase().includes(q.toLowerCase()));
    return list;
  }, [config, value.providerId, q]);

  const toolRows = useMemo(() => {
    if (!config || !value.toolId) return [];
    let list = (config.toolModels || {})[value.toolId] || [];
    if (q) list = list.filter((m) => m.id.toLowerCase().includes(q.toLowerCase()));
    return list;
  }, [config, value.toolId, q]);

  if (error && !config) {
    return (
      <B className="bordered" onClick={() => notice("AI settings are unavailable: " + error)}>
        <WandSparkles /> AI unavailable
      </B>
    );
  }
  const providers = (config?.providers || []).filter((p) => p.enabled);
  const toolsList = (config?.tools || []).filter((t) => t.enabled);
  if (!providers.length && !toolsList.length) {
    return (
      <B className="bordered" onClick={onManage ? () => onManage() : () => notice("Add a provider or tool in AI settings first.")}>
        <Settings2 /> {compact ? "" : "Add AI provider or tool"}
      </B>
    );
  }

  return (
    <div className="modelPick row" ref={rootRef}>
      <button
        type="button"
        className={"btn bordered" + (label ? "" : " ghost")}
        title={label || "Select provider and model"}
        onClick={() => setOpen((v) => !v)}
      >
        <Cpu size={14} />
        {compact ? "" : <span>{label || ("Stage default · " + (STAGE_LABELS[stage] || stage))}</span>}
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="popup modelPopup" role="dialog" aria-label="Model picker">
          <div className="row">
            <input
              autoFocus
              placeholder="Search models…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search models"
              style={{ flex: 1 }}
            />
            {onManage && (
              <B tip="Manage providers and defaults" onClick={() => { setOpen(false); onManage(); }}>
                <Settings2 size={14} />
              </B>
            )}
          </div>
          {providers.map((p) => (
            <div key={p.id} className="stack" style={{ gap: 2 }}>
              <button
                type="button"
                className={"providerHead " + (value.providerId === p.id ? "selected" : "")}
                onClick={() => onChange({ providerId: p.id, toolId: "", model: "" })}
              >
                {p.name}
                <small>{p.kind}</small>
              </button>
              {value.providerId === p.id &&
                (rows.length ? (
                  rows.map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      className={"modelRow " + (value.model === m.id ? "selected" : "")}
                      onClick={() => {
                        onChange({ providerId: p.id, toolId: "", model: m.id });
                        setOpen(false);
                        setQ("");
                      }}
                    >
                      {m.starred ? <Star size={12} className="starred" /> : <Star size={12} className="dim" />}
                      <span>{m.id}</span>
                      <small>{m.source}</small>
                    </button>
                  ))
                ) : (
                  <small className="muted" style={{ padding: "4px 10px" }}>
                    No models yet — refresh in AI settings
                  </small>
                ))}
            </div>
          ))}
          {toolsList.length > 0 && (
            <div className="pickerGroupLabel">External tools</div>
          )}
          {toolsList.map((t) => (
            <div key={t.id} className="stack" style={{ gap: 2 }}>
              <button
                type="button"
                className={"providerHead " + (value.toolId === t.id ? "selected" : "")}
                onClick={() => onChange({ providerId: "", toolId: t.id, model: "" })}
              >
                <Terminal size={12} />
                {t.name}
                <small>{t.kind}</small>
              </button>
              {value.toolId === t.id &&
                (toolRows.length ? (
                  toolRows.map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      className={"modelRow " + (value.model === m.id ? "selected" : "")}
                      onClick={() => {
                        onChange({ providerId: "", toolId: t.id, model: m.id });
                        setOpen(false);
                        setQ("");
                      }}
                    >
                      {m.starred ? <Star size={12} className="starred" /> : <Star size={12} className="dim" />}
                      <span>{m.id}</span>
                      <small>{m.source}</small>
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    className={"modelRow " + (value.model === "" ? "selected" : "")}
                    onClick={() => {
                      onChange({ providerId: "", toolId: t.id, model: "" });
                      setOpen(false);
                      setQ("");
                    }}
                  >
                    <span className="muted">tool default model</span>
                  </button>
                ))}
            </div>
          ))}
          <div className="row">
            <B className="bordered" onClick={() => reload()}>
              <Search size={14} /> Refresh
            </B>
            <B
              className="bordered"
              onClick={() => {
                onChange(NONE);
                setOpen(false);
              }}
            >
              Clear
            </B>
          </div>
        </div>
      )}
    </div>
  );
}
