import { CodeXml, Music, Plus, Sparkles } from "lucide-react";
import type { LibraryElement } from "../../types";
import { Badge } from "../../components/ui";

export function ElementCard({
  element,
  selected,
  onSelect,
  onInsert,
}: {
  element: LibraryElement;
  selected: boolean;
  onSelect: () => void;
  onInsert: () => void;
}) {
  const colors: string[] = Array.isArray(element.data?.colors) ? element.data.colors : [];
  const bg = typeof element.data?.background === "string" && element.data.background.startsWith("#")
    ? element.data.background
    : colors[0] || "#161426";

  return (
    <div
      onClick={onSelect}
      className={`group rounded-lg border p-2.5 cursor-pointer transition-all flex flex-col gap-2 ${
        selected
          ? "bg-[var(--accent-soft)] border-[var(--accent)]/60 shadow-[0_0_0_1px_rgba(139,92,246,0.28)]"
          : "bg-[var(--bg-panel)] border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
      }`}
    >
      <div className="flex items-start gap-2.5">
        {/* Visual indicator tile */}
        <div
          className="w-11 h-11 rounded-md border border-white/10 shrink-0 flex items-center justify-center overflow-hidden"
          style={{ background: bg }}
        >
          {colors.length >= 2 ? (
            <div className="w-full h-full grid grid-cols-2 grid-rows-2">
              {colors.slice(0, 4).map((c, i) => (
                <div key={`${c}-${i}`} style={{ backgroundColor: c }} />
              ))}
            </div>
          ) : element.kind === "sound" ? (
            <Music className="w-4 h-4 text-[var(--cyan)]" />
          ) : element.code ? (
            <CodeXml className="w-4 h-4 text-[#c4b5fd]" />
          ) : (
            <Sparkles className="w-4 h-4 text-[var(--text-muted)]" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">{element.name}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onInsert();
              }}
              title="Insert into active scene"
              className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--accent)] text-white text-[10px] font-medium cursor-pointer transition-opacity shrink-0"
            >
              <Plus className="w-2.5 h-2.5" /> Add
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 mt-1">
            <Badge tone={element.origin === "builtin" ? "cyan" : "accent"}>
              {element.origin}
            </Badge>
            {element.code && <Badge tone="emerald">code</Badge>}
            <span className="text-[10px] text-[var(--text-muted)] font-mono-code">v{element.version}</span>
          </div>
        </div>
      </div>

      {element.description && (
        <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 leading-snug">{element.description}</p>
      )}

      {element.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {element.tags.slice(0, 4).map((tag) => (
            <span
              key={tag}
              className="px-1.5 py-0.2 rounded bg-[var(--bg-app)] border border-[var(--border)] text-[9.5px] text-[var(--text-secondary)]"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
