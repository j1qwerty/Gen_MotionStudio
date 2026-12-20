import { useMemo, useState } from "react";
import {
  Ban,
  Download,
  Film,
  Play,
  RefreshCw,
  RotateCw,
  Search,
  Video,
} from "lucide-react";
import type { Job } from "../types";
import { useStudio } from "../store/studioStore";
import { api } from "../lib/api";
import { emitToast, formatStamp } from "../lib/utils";
import { Badge, Button, EmptyState } from "../components/ui";

export function RendersView() {
  const { jobs, refreshJobs, setModal } = useStudio();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [watching, setWatching] = useState<Job | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((j) => {
      if (statusFilter !== "all" && j.status !== statusFilter) return false;
      if (!q) return true;
      return j.project.name.toLowerCase().includes(q) || j.id.toLowerCase().includes(q);
    });
  }, [jobs, search, statusFilter]);

  const cancelJob = async (id: string) => {
    try {
      await api.cancelJob(id);
      await refreshJobs();
      emitToast("Render job cancelled");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const retryJob = async (job: Job) => {
    try {
      await api.queueJob(job.project, job.scene);
      await refreshJobs();
      emitToast("Re-queued render job", "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col bg-[var(--bg-app)] overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border)] bg-[var(--bg-surface)] shrink-0">
        <div>
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <Film className="w-4 h-4 text-[var(--accent)]" /> Renders & Export Queue
          </h2>
          <p className="text-[11px] text-[var(--text-muted)]">
            {jobs.length} total job(s) · {jobs.filter((j) => j.status === "running" || j.status === "queued").length} active
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search renders…"
              className="h-8 rounded-md border border-[var(--border)] bg-[var(--bg-input)] pl-8 pr-2 text-[12px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-focus)]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 text-[12px] text-[var(--text-primary)]"
          >
            <option value="all">All statuses</option>
            <option value="queued">Queued</option>
            <option value="running">Running</option>
            <option value="done">Done</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <Button variant="subtle" size="sm" onClick={refreshJobs}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={() => setModal("export")}>
            <Video className="w-3.5 h-3.5" /> New Export
          </Button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 overflow-auto p-5 flex flex-col gap-2.5">
          {filtered.map((j) => {
            const pct = Math.round((j.progress || 0) * 100);
            const hasVideo = j.files?.includes("final.mp4");
            const tone =
              j.status === "done"
                ? "emerald"
                : j.status === "running"
                  ? "accent"
                  : j.status === "failed"
                    ? "rose"
                    : j.status === "queued"
                      ? "cyan"
                      : "neutral";
            return (
              <div
                key={j.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-4 flex flex-col gap-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Badge tone={tone}>{j.status}</Badge>
                    <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                      {j.project.name}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] font-mono-code">
                      {j.scene ? "Single scene" : "Full video"} · {j.id.slice(0, 8)}
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">{formatStamp(j.created)}</span>
                </div>

                {(j.status === "running" || j.status === "queued") && (
                  <div className="flex items-center gap-2.5">
                    <div className="flex-1 h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[var(--accent)] to-[var(--cyan)] transition-all"
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-mono-code text-[var(--text-secondary)] w-10 text-right">
                      {pct}%
                    </span>
                  </div>
                )}

                {j.message && <p className="text-[11.5px] text-[var(--text-secondary)]">{j.message}</p>}

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {hasVideo && (
                    <Button variant="primary" size="xs" onClick={() => setWatching(j)}>
                      <Play className="w-3 h-3" /> Watch MP4
                    </Button>
                  )}
                  {(j.files || []).map((file) => (
                    <a
                      key={file}
                      href={api.jobFileUrl(j.id, file)}
                      download={file}
                      className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[11px] text-[var(--text-primary)]"
                    >
                      <Download className="w-3 h-3" /> {file}
                    </a>
                  ))}
                  {(j.status === "queued" || j.status === "running") && (
                    <Button variant="danger" size="xs" onClick={() => cancelJob(j.id)}>
                      <Ban className="w-3 h-3" /> Cancel
                    </Button>
                  )}
                  {(j.status === "failed" || j.status === "cancelled") && (
                    <Button variant="accent" size="xs" onClick={() => retryJob(j)}>
                      <RotateCw className="w-3 h-3" /> Retry
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <EmptyState
              icon={<Film className="w-6 h-6" />}
              title="No renders yet"
              description="Click Export to queue a full video or single-scene FFmpeg render."
              action={
                <Button variant="primary" size="sm" onClick={() => setModal("export")}>
                  <Video className="w-3.5 h-3.5" /> Export Video
                </Button>
              }
            />
          )}
        </div>

        {watching && (
          <aside className="w-[460px] shrink-0 border-l border-[var(--border)] bg-[var(--bg-surface)] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-[13px] font-semibold truncate">{watching.project.name}</div>
                <div className="text-[10.5px] text-[var(--text-muted)]">final.mp4</div>
              </div>
              <Button variant="ghost" size="xs" onClick={() => setWatching(null)}>
                Close
              </Button>
            </div>
            <video
              controls
              autoPlay
              src={api.jobFileUrl(watching.id, "final.mp4")}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-black"
            />
          </aside>
        )}
      </div>
    </div>
  );
}
