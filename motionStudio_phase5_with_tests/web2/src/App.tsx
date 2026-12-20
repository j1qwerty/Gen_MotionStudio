import { useEffect } from "react";
import {
  Clapperboard,
  CloudCheck,
  CloudOff,
  CodeXml,
  Cpu,
  Download,
  Film,
  FolderOpen,
  HelpCircle,
  MessageSquare,
  Moon,
  Music,
  Palette,
  Redo2,
  Search,
  Settings,
  Sparkles,
  Sun,
  SwatchBook,
  Undo2,
  Users,
  Wand2,
  Zap,
} from "lucide-react";
import type { WorkspaceTab } from "./types";
import { useStudio } from "./store/studioStore";
import { StudioView } from "./views/StudioView";
import { ElementStudioView } from "./views/ElementStudioView";
import { AutomationView } from "./views/AutomationView";
import { RendersView } from "./views/RendersView";
import { ProjectsModal } from "./modals/ProjectsModal";
import { ProjectSettingsModal } from "./modals/ProjectSettingsModal";
import { ExportModal } from "./modals/ExportModal";
import { AiSettingsModal } from "./modals/AiSettingsModal";
import { HelpModal } from "./modals/HelpModal";
import { CommandPalette } from "./components/CommandPalette";
import { ToastHost } from "./components/ToastHost";
import { Button, Modal, Spinner } from "./components/ui";

const TABS: { id: WorkspaceTab; label: string; icon: typeof Clapperboard; accent?: boolean }[] = [
  { id: "studio", label: "Studio", icon: Clapperboard },
  { id: "scenes", label: "Scenes", icon: Film },
  { id: "characters", label: "Characters", icon: Users },
  { id: "styles", label: "Styles", icon: Palette },
  { id: "palettes", label: "Palettes", icon: SwatchBook },
  { id: "animations", label: "Animations", icon: Wand2 },
  { id: "effects", label: "Effects", icon: Zap },
  { id: "sounds", label: "Sounds", icon: Music },
  { id: "dialogue", label: "Dialogue", icon: MessageSquare },
  { id: "snippets", label: "Snippets", icon: CodeXml },
  { id: "automation", label: "Automation", icon: Sparkles, accent: true },
  { id: "renders", label: "Renders", icon: Download },
];

export function App() {
  const {
    loading,
    bootError,
    reloadAll,
    activeTab,
    setActiveTab,
    modal,
    setModal,
    project,
    saveState,
    saveError,
    saveNow,
    undo,
    redo,
    canUndo,
    canRedo,
    setPlaying,
    seek,
    time,
    theme,
    toggleTheme,
    jobs,
    aiConfig,
    externalTools,
    confirmState,
    closeConfirm,
  } = useStudio();

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          target.closest(".cm-editor"));

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setModal(modal === "commands" ? "" : "commands");
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveNow();
        return;
      }
      if (inField || modal) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (e.code === "Space" && activeTab === "studio") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === "ArrowRight" && activeTab === "studio") {
        e.preventDefault();
        seek(time + (e.shiftKey ? 1 : 1 / (project.fps || 30)));
      } else if (e.key === "ArrowLeft" && activeTab === "studio") {
        e.preventDefault();
        seek(time - (e.shiftKey ? 1 : 1 / (project.fps || 30)));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal, setModal, saveNow, undo, redo, activeTab, setPlaying, seek, time, project.fps]);

  if (loading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center gap-3 bg-[var(--bg-app)] text-[var(--text-primary)]">
        <img src="/mark.svg" alt="MotionStudio" className="w-10 h-10" />
        <div className="text-[16px] font-semibold tracking-tight">MotionStudio</div>
        <div className="flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
          <Spinner /> Connecting to local motion engine…
        </div>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center gap-3 bg-[var(--bg-app)] text-[var(--text-primary)] p-6 text-center">
        <img src="/mark.svg" alt="MotionStudio" className="w-10 h-10" />
        <h1 className="text-[17px] font-semibold">Unable to reach MotionStudio API</h1>
        <p className="text-[12.5px] text-[var(--text-muted)] max-w-md">{bootError}</p>
        <p className="text-[11px] font-mono-code text-[var(--text-secondary)]">
          Expected API at http://127.0.0.1:8877
        </p>
        <Button variant="primary" size="md" onClick={reloadAll}>
          Retry Connection
        </Button>
      </div>
    );
  }

  const activeJobs = jobs.filter((j) => j.status === "running" || j.status === "queued");
  const activeJobPct = activeJobs[0] ? Math.round((activeJobs[0].progress || 0) * 100) : null;
  const connectedCount =
    externalTools.filter((t) => t.enabled).length +
    (aiConfig?.providers.filter((p) => p.enabled).length ?? 0);

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--bg-app)] text-[var(--text-primary)] overflow-hidden">
      {/* Primary Topbar */}
      <header className="h-12 shrink-0 flex items-center justify-between gap-3 px-3.5 border-b border-[var(--border)] bg-[var(--bg-surface)]">
        {/* Left: Brand + Project Switcher + Save State */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab("studio")}
            className="flex items-center gap-2 cursor-pointer shrink-0 group"
            title="MotionStudio Home"
          >
            <img src="/mark.svg" alt="" className="w-6 h-6" />
            <span className="text-[13.5px] font-bold tracking-tight bg-gradient-to-r from-[var(--text-primary)] to-[#c4b5fd] bg-clip-text text-transparent">
              MotionStudio
            </span>
          </button>

          <div className="h-4 w-px bg-[var(--border)]" />

          <button
            type="button"
            onClick={() => setModal("projects")}
            className="inline-flex items-center gap-1.5 h-7.5 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-panel)] hover:bg-[var(--bg-hover)] text-[12px] font-medium text-[var(--text-primary)] max-w-[220px] cursor-pointer transition-colors"
            title="Switch or manage projects"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span className="truncate">{project.name}</span>
          </button>

          <div className="hidden sm:flex items-center gap-1 text-[11px]">
            {saveState === "saving" ? (
              <span className="flex items-center gap-1 text-[var(--text-muted)]">
                <Spinner className="w-3 h-3" /> Saving…
              </span>
            ) : saveState === "error" ? (
              <button
                type="button"
                onClick={saveNow}
                className="flex items-center gap-1 text-[var(--rose)] cursor-pointer hover:underline"
                title={saveError}
              >
                <CloudOff className="w-3.5 h-3.5" /> Retry save
              </button>
            ) : (
              <span className="flex items-center gap-1 text-[var(--emerald)]">
                <CloudCheck className="w-3.5 h-3.5" /> {saveState === "dirty" ? "Unsaved" : "Saved"}
              </span>
            )}
          </div>

          <div className="hidden md:flex items-center gap-0.5 ml-1">
            <Button variant="ghost" size="xs" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)">
              <Undo2 className="w-3.5 h-3.5" />
            </Button>
            <Button variant="ghost" size="xs" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)">
              <Redo2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        {/* Right: Quick Search, AI/CLI Config, Theme, Settings, Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setModal("commands")}
            className="hidden lg:inline-flex items-center gap-2 h-7.5 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-input)] hover:border-[var(--border-strong)] text-[11.5px] text-[var(--text-muted)] cursor-pointer transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search…</span>
            <kbd className="font-mono-code text-[9.5px] px-1 rounded bg-[var(--bg-elevated)] border border-[var(--border)]">
              ⌘K
            </kbd>
          </button>

          <Button variant="subtle" size="sm" onClick={() => setModal("ai-settings")} title="Configure AI Providers & CLI Tools">
            <Cpu className="w-3.5 h-3.5 text-[var(--cyan)]" />
            <span className="hidden sm:inline">AI & CLIs</span>
            {connectedCount > 0 && (
              <span className="px-1.5 py-0 rounded-full bg-[var(--cyan-soft)] text-[var(--cyan)] text-[10px] font-semibold">
                {connectedCount}
              </span>
            )}
          </Button>

          {activeJobs.length > 0 && (
            <Button variant="accent" size="sm" onClick={() => setActiveTab("renders")}>
              <Spinner className="w-3 h-3" /> {activeJobPct ?? 0}%
            </Button>
          )}

          <Button variant="ghost" size="sm" onClick={toggleTheme} title="Toggle dark/light theme" className="w-8 px-0">
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setModal("settings")} title="Project settings & history" className="w-8 px-0">
            <Settings className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setModal("help")} title="Shortcuts & help" className="w-8 px-0">
            <HelpCircle className="w-3.5 h-3.5" />
          </Button>
          <Button variant="primary" size="sm" onClick={() => setModal("export")}>
            <Download className="w-3.5 h-3.5" /> Export
          </Button>
        </div>
      </header>

      {/* Secondary Workspace Navigation Tabs (Code Motion Graphics First!) */}
      <nav className="h-10 shrink-0 flex items-center gap-0.5 px-3 border-b border-[var(--border)] bg-[var(--bg-panel)] overflow-x-auto">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-[12px] font-medium whitespace-nowrap cursor-pointer transition-all ${
                active
                  ? tab.accent
                    ? "bg-gradient-to-r from-[var(--accent)] to-[#0891b2] text-white shadow-sm"
                    : "bg-[var(--bg-active)] text-[var(--text-primary)] border border-[var(--accent)]/40"
                  : tab.accent
                    ? "text-[#c4b5fd] hover:bg-[var(--accent-soft)] border border-transparent"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Active Workspace View */}
      <div className="flex-1 flex w-full min-w-0 min-h-0 overflow-hidden">
        {activeTab === "studio" && <StudioView />}
        {activeTab === "scenes" && <ElementStudioView kind="scene" />}
        {activeTab === "characters" && <ElementStudioView kind="character" />}
        {activeTab === "styles" && <ElementStudioView kind="style" />}
        {activeTab === "palettes" && <ElementStudioView kind="palette" />}
        {activeTab === "animations" && <ElementStudioView kind="animation" />}
        {activeTab === "effects" && <ElementStudioView kind="effect" />}
        {activeTab === "sounds" && <ElementStudioView kind="sound" />}
        {activeTab === "dialogue" && <ElementStudioView kind="dialogue" />}
        {activeTab === "snippets" && <ElementStudioView kind="snippet" />}
        {activeTab === "automation" && <AutomationView />}
        {activeTab === "renders" && <RendersView />}
      </div>

      {/* Modals */}
      <ProjectsModal open={modal === "projects"} onClose={() => setModal("")} />
      <ProjectSettingsModal open={modal === "settings"} onClose={() => setModal("")} />
      <ExportModal open={modal === "export"} onClose={() => setModal("")} />
      <AiSettingsModal open={modal === "ai-settings"} onClose={() => setModal("")} />
      <HelpModal open={modal === "help"} onClose={() => setModal("")} />
      <CommandPalette open={modal === "commands"} onClose={() => setModal("")} />

      <Modal
        open={Boolean(confirmState)}
        onClose={closeConfirm}
        title="Confirm action"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={closeConfirm}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                confirmState?.onConfirm();
                closeConfirm();
              }}
            >
              {confirmState?.confirmLabel || "Confirm"}
            </Button>
          </>
        }
      >
        <div className="p-5 text-[13px] text-[var(--text-primary)]">{confirmState?.message}</div>
      </Modal>

      <ToastHost />
    </div>
  );
}
