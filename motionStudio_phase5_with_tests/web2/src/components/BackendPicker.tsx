import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Cpu, Search, Settings2, Star, Terminal } from "lucide-react";
import type { BackendChoice } from "../types";
import { useStudio } from "../store/studioStore";
import { TOOL_KIND_LABELS } from "../lib/utils";
import { Button } from "./ui";

/** Unified selector for BOTH API Key LLM providers AND External CLIs (Codex, Antigravity, OpenCode, Claude Code, Gemini). */
export function BackendPicker({
  stage,
  value,
  onChange,
  compact = false,
}: {
  stage: string;
  value: BackendChoice;
  onChange: (next: BackendChoice) => void;
  compact?: boolean;
}) {
  const { aiConfig, setModal, activeBackendChoice } = useStudio();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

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

  // Auto-populate with stage default if empty
  useEffect(() => {
    if (!aiConfig || value.providerId || value.toolId) return;
    const def = activeBackendChoice(stage);
    if (def.providerId || def.toolId) onChange(def);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiConfig, stage]);

  const providers = useMemo(
    () => (aiConfig?.providers ?? []).filter((p) => p.enabled),
    [aiConfig],
  );
  const tools = useMemo(
    () => (aiConfig?.tools ?? []).filter((t) => t.enabled),
    [aiConfig],
  );

  const selectedLabel = useMemo(() => {
    if (value.providerId) {
      const p = providers.find((x) => x.id === value.providerId);
      if (p) return `${p.name}${value.model ? ` · ${value.model}` : ""}`;
    }
    if (value.toolId) {
      const t = tools.find((x) => x.id === value.toolId);
      if (t) return `${t.name}${value.model ? ` · ${value.model}` : " · default"}`;
    }
    return "Select AI / CLI";
  }, [providers, tools, value]);

  const isTool = Boolean(value.toolId && !value.providerId);

  if (!providers.length && !tools.length) {
    return (
      <Button variant="accent" size="xs" onClick={() => setModal("ai-settings")}>
        <Settings2 className="w-3 h-3" />
        {compact ? "Setup AI" : "Connect API or CLI Tool"}
      </Button>
    );
  }

  const activeModels = value.providerId
    ? aiConfig?.models[value.providerId] ?? []
    : value.toolId
      ? (aiConfig?.toolModels ?? {})[value.toolId] ?? []
      : [];

  const filteredModels = q
    ? activeModels.filter((m) => m.id.toLowerCase().includes(q.toLowerCase()))
    : activeModels;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 h-7.5 max-w-[260px] rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] px-2.5 text-[11.5px] font-medium text-[var(--text-primary)] cursor-pointer transition-colors"
      >
        {isTool ? (
          <Terminal className="w-3.5 h-3.5 text-[var(--cyan)] shrink-0" />
        ) : (
          <Cpu className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
        )}
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
      </button>

      {open && (
        <div
          className="absolute right-0 top-9 z-40 w-80 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-hidden flex flex-col max-h-[420px]"
          style={{ boxShadow: "var(--shadow-lg)" }}
        >
          <div className="p-2 border-b border-[var(--border)] bg-[var(--bg-panel)] flex flex-col gap-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              CLI Tools (Local)
            </div>
            {tools.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {tools.map((t) => {
                  const selected = value.toolId === t.id && !value.providerId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        const tModels = (aiConfig?.toolModels ?? {})[t.id] ?? [];
                        const first = tModels.find((m) => m.starred) ?? tModels[0];
                        onChange({ providerId: "", toolId: t.id, model: first?.id ?? "" });
                      }}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer border transition-colors ${
                        selected
                          ? "bg-[var(--cyan-soft)] border-[var(--cyan)]/50 text-[var(--cyan)]"
                          : "bg-[var(--bg-elevated)] border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Terminal className="w-3 h-3" />
                      {t.name || TOOL_KIND_LABELS[t.kind] || t.kind}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="text-[11px] text-[var(--text-muted)]">
                No CLI tools added (Codex, Antigravity, OpenCode, Claude Code…)
              </div>
            )}

            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mt-1">
              LLM API Providers
            </div>
            {providers.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {providers.map((p) => {
                  const selected = value.providerId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        const pModels = aiConfig?.models[p.id] ?? [];
                        const first = pModels.find((m) => m.starred) ?? pModels[0];
                        onChange({ providerId: p.id, toolId: "", model: first?.id ?? "" });
                      }}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer border transition-colors ${
                        selected
                          ? "bg-[var(--accent-soft)] border-[var(--accent)]/50 text-[#c4b5fd]"
                          : "bg-[var(--bg-elevated)] border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Cpu className="w-3 h-3" />
                      {p.name}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="text-[11px] text-[var(--text-muted)]">No API providers added yet.</div>
            )}
          </div>

          <div className="p-2 border-b border-[var(--border)]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search models…"
                className="w-full h-7 rounded-md bg-[var(--bg-input)] border border-[var(--border)] pl-7 pr-2 text-[11.5px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-focus)]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-auto p-1">
            {value.toolId && !value.providerId && (
              <button
                type="button"
                onClick={() => {
                  onChange({ ...value, model: "" });
                  setOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-md text-[11.5px] cursor-pointer transition-colors ${
                  !value.model
                    ? "bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                Use CLI default model
              </button>
            )}
            {filteredModels.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onChange({ ...value, model: m.id });
                  setOpen(false);
                }}
                className={`w-full flex items-center gap-2 text-left px-2.5 py-1.5 rounded-md text-[11.5px] cursor-pointer transition-colors ${
                  value.model === m.id
                    ? "bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                {m.starred && <Star className="w-3 h-3 text-[var(--amber)] fill-[var(--amber)] shrink-0" />}
                <span className="truncate font-mono-code">{m.id}</span>
              </button>
            ))}
            {filteredModels.length === 0 && (
              <div className="px-3 py-4 text-center text-[11px] text-[var(--text-muted)]">
                No models listed. Fetch or add models in AI Settings.
              </div>
            )}
          </div>

          <div className="p-2 border-t border-[var(--border)] bg-[var(--bg-panel)] flex justify-between items-center">
            <span className="text-[10px] text-[var(--text-muted)]">Stage: {stage}</span>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                setOpen(false);
                setModal("ai-settings");
              }}
            >
              <Settings2 className="w-3 h-3" /> Configure AI & CLIs
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
