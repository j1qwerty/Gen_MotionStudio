import { useMemo, useState } from "react";
import { Copy, Download, FolderOpen, Plus, Search, Upload } from "lucide-react";
import type { Project } from "../types";
import { useStudio } from "../store/studioStore";
import { api } from "../lib/api";
import { cloneDeep, clock, emitToast, lengthOf, newScene, pickFile, uid } from "../lib/utils";
import { Badge, Button, Input, Modal, SelectField } from "../components/ui";

export function ProjectsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { projects, project, switchProject, createProject, refreshProjects } = useStudio();
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");
  const [format, setFormat] = useState("1280x720");
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) => p.name.toLowerCase().includes(q) || (p.tags || []).some((t) => t.toLowerCase().includes(q)),
    );
  }, [projects, search]);

  const handleCreate = async () => {
    const name = newName.trim() || `Motion Project ${projects.length + 1}`;
    const [width, height] = format.split("x").map(Number);
    setCreating(true);
    try {
      const fresh: Project = {
        version: 1,
        id: uid(),
        name,
        tags: [],
        archived: false,
        width,
        height,
        fps: 30,
        mode: "code",
        styles: [],
        scenes: [newScene("Opening Scene", 5)],
        presets: [],
        characters: [],
        templates: [],
        audio: [],
        speech: false,
        voice: "",
        captions: false,
        markers: [],
      };
      await createProject(fresh);
      setNewName("");
      onClose();
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setCreating(false);
    }
  };

  const handleDuplicate = async (p: Project) => {
    try {
      const copy = cloneDeep(p);
      copy.id = uid();
      copy.name = `${p.name} copy`;
      await createProject(copy);
      onClose();
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const handleImportBundle = async () => {
    const file = await pickFile(".zip");
    if (!file) return;
    try {
      const imported = await api.importBundle(file);
      await refreshProjects();
      switchProject(imported.id);
      emitToast(`Imported bundle "${imported.name}"`, "success");
      onClose();
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Project Library"
      subtitle={`${projects.length} local project(s)`}
      size="lg"
    >
      <div className="p-5 flex flex-col gap-4">
        {/* Create bar */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-3.5 flex flex-wrap items-end gap-2.5">
          <div className="flex-1 min-w-[200px]">
            <Input
              label="New project name"
              placeholder="e.g. Product Launch Reel"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            />
          </div>
          <SelectField
            label="Canvas format"
            value={format}
            options={[
              ["1280x720", "16:9 · 1280×720"],
              ["1920x1080", "16:9 · 1920×1080"],
              ["1080x1920", "9:16 · 1080×1920"],
              ["1080x1080", "1:1 · 1080×1080"],
            ]}
            onChange={setFormat}
            className="w-44"
          />
          <Button variant="primary" size="md" onClick={handleCreate} disabled={creating}>
            <Plus className="w-4 h-4" /> Create
          </Button>
          <Button variant="subtle" size="md" onClick={handleImportBundle}>
            <Upload className="w-4 h-4" /> Import ZIP
          </Button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter projects by name or tag…"
            className="w-full h-8.5 rounded-lg border border-[var(--border)] bg-[var(--bg-input)] pl-9 pr-3 text-[12px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-focus)]"
          />
        </div>

        {/* Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((p) => {
            const isActive = p.id === project.id;
            return (
              <div
                key={p.id}
                className={`rounded-xl border p-4 flex flex-col gap-3 transition-colors ${
                  isActive
                    ? "bg-[var(--accent-soft)] border-[var(--accent)]/60"
                    : "bg-[var(--bg-panel)] border-[var(--border)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate">{p.name}</span>
                      {isActive && <Badge tone="accent">Active</Badge>}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] font-mono-code mt-0.5">
                      {p.width}×{p.height} · {p.fps}fps · {p.scenes.length} scenes · {clock(lengthOf(p))}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant={isActive ? "subtle" : "primary"}
                    size="xs"
                    onClick={() => {
                      switchProject(p.id);
                      onClose();
                    }}
                  >
                    <FolderOpen className="w-3 h-3" /> {isActive ? "Current" : "Open"}
                  </Button>
                  <Button variant="subtle" size="xs" onClick={() => handleDuplicate(p)}>
                    <Copy className="w-3 h-3" /> Duplicate
                  </Button>
                  <a
                    href={api.exportBundleUrl(p.id)}
                    download={`${p.id}.zip`}
                    className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[11px] text-[var(--text-secondary)]"
                  >
                    <Download className="w-3 h-3" /> Bundle
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
