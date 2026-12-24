import { useEffect, useMemo, useRef, useState } from "react";
import {
  Clapperboard,
  CodeXml,
  Cpu,
  Download,
  Film,
  FolderOpen,
  Layers,
  MessageSquare,
  Music,
  Palette,
  Play,
  Plus,
  Search,
  Sparkles,
  SwatchBook,
  Users,
  Wand2,
  Zap,
} from "lucide-react";
import type { WorkspaceTab } from "../types";
import { useStudio } from "../store/studioStore";

type CmdItem = {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: typeof Play;
  run: () => void;
};

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const {
    project,
    elements,
    setActiveTab,
    setModal,
    jumpToElement,
    addScene,
    setPlaying,
    playing,
    seek,
    toggleTheme,
    theme,
  } = useStudio();
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setCursor(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<CmdItem[]>(() => {
    const tabItems: [WorkspaceTab, string, typeof Play][] = [
      ["studio", "Open Studio (Video Editor)", Clapperboard],
      ["scenes", "Open Scenes Tab", Film],
      ["characters", "Open Characters Tab", Users],
      ["styles", "Open Styles & Backgrounds Tab", Palette],
      ["palettes", "Open Palettes Tab", SwatchBook],
      ["animations", "Open Animations Tab", Wand2],
      ["effects", "Open Effects Tab", Zap],
      ["sounds", "Open Sounds & Music Tab", Music],
      ["dialogue", "Open Dialogue Tab", MessageSquare],
      ["snippets", "Open Code Snippets Tab", CodeXml],
      ["automation", "Open Whole Video Automation Mode", Sparkles],
      ["renders", "Open Renders Queue", Download],
    ];

    const list: CmdItem[] = [
      ...tabItems.map(([tab, label, icon]) => ({
        id: `tab:${tab}`,
        group: "Navigate",
        label,
        icon,
        run: () => setActiveTab(tab),
      })),
      {
        id: "act:play",
        group: "Actions",
        label: playing ? "Pause preview" : "Play preview",
        hint: "Space",
        icon: Play,
        run: () => setPlaying((p) => !p),
      },
      {
        id: "act:scene",
        group: "Actions",
        label: "Add new scene to project",
        icon: Plus,
        run: () => addScene(),
      },
      {
        id: "act:projects",
        group: "Actions",
        label: "Open Project Library",
        icon: FolderOpen,
        run: () => setModal("projects"),
      },
      {
        id: "act:export",
        group: "Actions",
        label: "Export video (MP4)",
        icon: Download,
        run: () => setModal("export"),
      },
      {
        id: "act:ai",
        group: "Actions",
        label: "Configure AI Providers & CLI Tools (Codex / Antigravity / OpenCode)",
        icon: Cpu,
        run: () => setModal("ai-settings"),
      },
      {
        id: "act:theme",
        group: "Actions",
        label: `Switch to ${theme === "dark" ? "light" : "dark"} theme`,
        icon: Layers,
        run: toggleTheme,
      },
    ];

    project.scenes.forEach((sc, idx) => {
      list.push({
        id: `scene:${sc.id}`,
        group: "Project Scenes",
        label: `Jump to Scene ${idx + 1}: ${sc.name}`,
        hint: `${sc.duration}s`,
        icon: Film,
        run: () => {
          let t = 0;
          for (let j = 0; j < idx; j++) t += project.scenes[j].duration;
          seek(t);
          setActiveTab("studio");
        },
      });
    });

    elements.slice(0, 80).forEach((el) => {
      list.push({
        id: `el:${el.id}`,
        group: "Library Elements",
        label: `${el.name}`,
        hint: `${el.kind} · ${el.origin}`,
        icon: Sparkles,
        run: () => jumpToElement(el.kind, el.id),
      });
    });

    return list;
  }, [project, elements, setActiveTab, setModal, jumpToElement, addScene, setPlaying, playing, seek, toggleTheme, theme]);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return items.slice(0, 24);
    return items
      .filter((x) => x.label.toLowerCase().includes(query) || x.group.toLowerCase().includes(query) || (x.hint || "").toLowerCase().includes(query))
      .slice(0, 24);
  }, [items, q]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setCursor((c) => Math.min(filtered.length - 1, c + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setCursor((c) => Math.max(0, c - 1));
      } else if (e.key === "Enter" && filtered[cursor]) {
        e.preventDefault();
        filtered[cursor].run();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, filtered, cursor, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[14vh] bg-black/65 backdrop-blur-[2px] p-4"
      onMouseDown={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-hidden"
        style={{ boxShadow: "var(--shadow-lg)" }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border)] bg-[var(--bg-panel)]">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setCursor(0);
            }}
            placeholder="Search tabs, characters, styles, scenes, actions…"
            className="flex-1 bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <kbd className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>
        <div className="max-h-80 overflow-auto p-1.5">
          {filtered.map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setCursor(idx)}
                onClick={() => {
                  item.run();
                  onClose();
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left cursor-pointer transition-colors ${
                  idx === cursor ? "bg-[var(--accent-soft)] text-[var(--text-primary)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 text-[var(--accent)]" />
                <span className="flex-1 text-[12.5px] truncate">{item.label}</span>
                <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                  {item.hint || item.group}
                </span>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="py-8 text-center text-[12px] text-[var(--text-muted)]">No matching commands.</div>
          )}
        </div>
      </div>
    </div>
  );
}
