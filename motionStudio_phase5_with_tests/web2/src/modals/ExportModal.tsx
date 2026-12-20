import { useState } from "react";
import { Download, Film, AlertTriangle } from "lucide-react";
import { useStudio } from "../store/studioStore";
import { api } from "../lib/api";
import { clock, emitToast, lengthOf } from "../lib/utils";
import { Button, Checkbox, Modal, SelectField, Spinner } from "../components/ui";

export function ExportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { project, scene, sceneIndex, patchProject, refreshJobs, setActiveTab, health } = useStudio();
  const [range, setRange] = useState<"full" | "scene">("full");
  const [busy, setBusy] = useState(false);

  const handleExport = async () => {
    setBusy(true);
    try {
      await api.queueJob(project, range === "scene" ? scene.id : "");
      await refreshJobs();
      emitToast("Render queued in background!", "success");
      onClose();
      setActiveTab("renders");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Export Video (MP4)"
      subtitle={`${project.name} · ${project.width}×${project.height} @ ${project.fps}fps`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleExport} disabled={busy || !health.ffmpeg}>
            {busy ? <Spinner className="w-3.5 h-3.5 text-white" /> : <Download className="w-3.5 h-3.5" />}
            Queue Render
          </Button>
        </>
      }
    >
      <div className="p-5 flex flex-col gap-4">
        {!health.ffmpeg && (
          <div className="flex items-start gap-2 rounded-lg bg-[var(--amber-soft)] border border-[var(--amber)]/40 p-3 text-[11.5px] text-[var(--amber)]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            FFmpeg was not detected on this system. Install FFmpeg to render MP4 exports.
          </div>
        )}

        <SelectField
          label="Render range"
          value={range}
          options={[
            ["full", `Whole video (${project.scenes.length} scenes · ${clock(lengthOf(project))})`],
            ["scene", `Scene ${sceneIndex + 1}: ${scene.name} (${scene.duration}s)`],
          ]}
          onChange={setRange}
        />

        <Checkbox
          label="Burn in captions & export SRT"
          checked={project.captions}
          onChange={(captions) => patchProject({ captions })}
        />

        <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-3 flex items-center gap-3 text-[11.5px] text-[var(--text-secondary)]">
          <Film className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <span>Finished MP4, cover image, and captions appear in the Renders tab automatically.</span>
        </div>
      </div>
    </Modal>
  );
}
