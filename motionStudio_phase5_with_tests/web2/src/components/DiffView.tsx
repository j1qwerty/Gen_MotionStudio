import { useMemo } from "react";
import { diffLines } from "../lib/diff";

export function DiffView({ before, after, maxLines = 220 }: { before: string; after: string; maxLines?: number }) {
  const lines = useMemo(() => diffLines(before, after), [before, after]);
  const added = lines.filter((l) => l.type === "add").length;
  const removed = lines.filter((l) => l.type === "del").length;
  const shown = lines.slice(0, maxLines);

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-input)] overflow-hidden flex flex-col">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[var(--border)] bg-[var(--bg-panel)] text-[11px]">
        <span className="font-medium text-[var(--text-secondary)]">Changes Diff</span>
        <div className="flex items-center gap-2 font-mono-code">
          <span className="text-[var(--emerald)]">+{added}</span>
          <span className="text-[var(--rose)]">-{removed}</span>
        </div>
      </div>
      <div className="overflow-auto max-h-72 font-mono-code text-[11.5px] leading-5">
        {added === 0 && removed === 0 ? (
          <div className="px-3 py-4 text-center text-[var(--text-muted)]">No differences detected.</div>
        ) : (
          shown.map((line, idx) => (
            <div
              key={idx}
              className={`flex px-2 whitespace-pre ${
                line.type === "add"
                  ? "bg-emerald-500/12 text-emerald-300"
                  : line.type === "del"
                    ? "bg-rose-500/12 text-rose-300"
                    : "text-[var(--text-muted)]"
              }`}
            >
              <span className="w-8 shrink-0 text-right pr-2 select-none opacity-50">
                {line.oldNum ?? ""}
              </span>
              <span className="w-8 shrink-0 text-right pr-2 select-none opacity-50">
                {line.newNum ?? ""}
              </span>
              <span className="w-4 shrink-0 select-none">
                {line.type === "add" ? "+" : line.type === "del" ? "-" : " "}
              </span>
              <span className="flex-1">{line.text}</span>
            </div>
          ))
        )}
        {lines.length > maxLines && (
          <div className="px-3 py-1.5 text-[10px] text-[var(--text-muted)] bg-[var(--bg-panel)]">
            Showing first {maxLines} of {lines.length} lines…
          </div>
        )}
      </div>
    </div>
  );
}
