import { useEffect, useState } from "react";
import { History, RotateCcw, Save } from "lucide-react";
import type { Revision } from "../types";
import { useStudio } from "../store/studioStore";
import { api } from "../lib/api";
import { emitToast, formatStamp } from "../lib/utils";
import { Button, Checkbox, Input, Modal, SelectField } from "../components/ui";

export function ProjectSettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { project, patchProject, mutateProject, health, theme, toggleTheme } = useStudio();
  const [versions, setVersions] = useState<Revision[]>([]);
  const [snapName, setSnapName] = useState("");

  useEffect(() => {
    if (!open) return;
    api.listVersions(project.id).then(setVersions).catch(() => setVersions([]));
  }, [open, project.id]);

  const createSnapshot = async () => {
    try {
      const label = snapName.trim() || `Snapshot ${new Date().toLocaleTimeString()}`;
      await api.createVersion(project.id, label);
      setVersions(await api.listVersions(project.id));
      setSnapName("");
      emitToast(`Saved snapshot "${label}"`, "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const restoreSnapshot = (rev: Revision) => {
    mutateProject(() => rev.project);
    emitToast(`Restored "${rev.name}"`, "success");
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Project Settings & History" subtitle={project.name} size="md">
      <div className="p-5 flex flex-col gap-5">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Project name"
            value={project.name}
            onChange={(e) => patchProject({ name: e.target.value })}
          />
          <Input
            label="Tags (comma separated)"
            value={(project.tags || []).join(", ")}
            onChange={(e) =>
              patchProject({
                tags: e.target.value
                  .split(",")
                  .map((t) => t.trim())
                  .filter(Boolean),
              })
            }
          />
          <SelectField
            label="Resolution"
            value={`${project.width}x${project.height}`}
            options={[
              ["1280x720", "1280 × 720 (16:9 HD)"],
              ["1920x1080", "1920 × 1080 (16:9 FHD)"],
              ["1080x1920", "1080 × 1920 (9:16 Vertical)"],
              ["1080x1080", "1080 × 1080 (1:1 Square)"],
            ]}
            onChange={(v) => {
              const [width, height] = v.split("x").map(Number);
              patchProject({ width, height });
            }}
          />
          <SelectField
            label="Frame rate"
            value={String(project.fps)}
            options={[
              ["24", "24 fps"],
              ["30", "30 fps"],
              ["60", "60 fps"],
            ]}
            onChange={(v) => patchProject({ fps: Number(v) })}
          />
        </div>

        <div className="flex flex-wrap gap-4 pt-3 border-t border-[var(--border)]">
          <Checkbox
            label="Burn-in captions"
            checked={project.captions}
            onChange={(captions) => patchProject({ captions })}
          />
          <Checkbox
            label="Windows TTS narration"
            checked={project.speech}
            onChange={(speech) => patchProject({ speech })}
          />
          <Button variant="subtle" size="xs" onClick={toggleTheme} className="ml-auto">
            Theme: {theme === "dark" ? "Dark Obsidian" : "Light Studio"}
          </Button>
        </div>

        {health.voices.length > 0 && (
          <SelectField
            label="Default Narration Voice"
            value={project.voice}
            options={[["", "System default"], ...health.voices.map((v): [string, string] => [v, v])]}
            onChange={(voice) => patchProject({ voice })}
          />
        )}

        {/* Version History */}
        <div className="pt-4 border-t border-[var(--border)] flex flex-col gap-2.5">
          <div className="text-[12.5px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <History className="w-4 h-4 text-[var(--accent)]" /> Revision Snapshots ({versions.length})
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <Input
                placeholder="Snapshot label…"
                value={snapName}
                onChange={(e) => setSnapName(e.target.value)}
              />
            </div>
            <Button variant="primary" size="sm" onClick={createSnapshot}>
              <Save className="w-3.5 h-3.5" /> Snapshot
            </Button>
          </div>
          <div className="flex flex-col gap-1.5 max-h-48 overflow-auto">
            {versions.map((rev) => (
              <div
                key={rev.id}
                className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] px-3 py-2"
              >
                <div>
                  <div className="text-[12px] font-medium text-[var(--text-primary)]">{rev.name}</div>
                  <div className="text-[10.5px] text-[var(--text-muted)]">{formatStamp(rev.created)}</div>
                </div>
                <Button variant="accent" size="xs" onClick={() => restoreSnapshot(rev)}>
                  <RotateCcw className="w-3 h-3" /> Restore
                </Button>
              </div>
            ))}
            {versions.length === 0 && (
              <div className="text-[11.5px] text-[var(--text-muted)] text-center py-4">No snapshots yet.</div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
