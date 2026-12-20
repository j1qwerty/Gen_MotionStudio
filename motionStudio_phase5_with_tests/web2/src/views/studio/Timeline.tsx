import { useRef, useState } from "react";
import {
  Copy,
  Flag,
  Magnet,
  MessageSquare,
  Music,
  Pause,
  Play,
  Plus,
  Scissors,
  SkipBack,
  Trash2,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useStudio } from "../../store/studioStore";
import { cloneDeep, emitToast, lengthOf, startOf, timecode, uid } from "../../lib/utils";
import { cueOffset } from "../../components/ScenePreview";
import { Badge, Button } from "../../components/ui";

export function Timeline() {
  const {
    project,
    scene,
    sceneIndex,
    time,
    seek,
    playing,
    setPlaying,
    selectedLayerId,
    selectLayer,
    addScene,
    deleteScene,
    duplicateScene,
    patchScene,
    patchProject,
    mutateProject,
    soloCueId,
    setSoloCueId,
    confirmAction,
  } = useStudio();

  const [zoom, setZoom] = useState(46); // px per second
  const [snap, setSnap] = useState(true);
  const trackScrollRef = useRef<HTMLDivElement>(null);

  const total = Math.max(1, lengthOf(project));
  const widthPx = Math.max(900, total * zoom + 160);

  const scrubFromClientX = (clientX: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    let target = (clientX - rect.left) / zoom;
    target = Math.max(0, Math.min(total, target));
    if (snap) {
      const snapPoints = [0, total, ...project.markers];
      project.scenes.forEach((_, idx) => snapPoints.push(startOf(project, idx)));
      for (const sp of snapPoints) {
        if (Math.abs(sp - target) * zoom < 8) {
          target = sp;
          break;
        }
      }
    }
    seek(target);
  };

  const splitAtPlayhead = () => {
    const sceneStart = startOf(project, sceneIndex);
    const local = time - sceneStart;
    if (local < 0.4 || local > scene.duration - 0.4) {
      emitToast("Move the playhead inside the scene (at least 0.4s from edges) to split.", "error");
      return;
    }
    const right = cloneDeep(scene);
    right.id = uid();
    right.name = `${scene.name} B`;
    right.duration = Number((scene.duration - local).toFixed(2));
    right.layers = right.layers.map((l) => ({ ...l, id: uid() }));
    mutateProject((d) => {
      const nextScenes = [...d.scenes];
      nextScenes[sceneIndex] = { ...nextScenes[sceneIndex], duration: Number(local.toFixed(2)) };
      nextScenes.splice(sceneIndex + 1, 0, right);
      return { ...d, scenes: nextScenes };
    });
    emitToast(`Split "${scene.name}" at ${local.toFixed(1)}s`, "success");
  };

  const toggleMarkerAtPlayhead = () => {
    const rounded = Number(time.toFixed(2));
    const exists = (project.markers || []).find((m) => Math.abs(m - rounded) < 0.25);
    const next = exists !== undefined
      ? project.markers.filter((m) => m !== exists)
      : [...(project.markers || []), rounded].sort((a, b) => a - b);
    patchProject({ markers: next });
  };

  const startTrimDrag = (e: React.PointerEvent, sId: string, initialDur: number) => {
    e.stopPropagation();
    const startX = e.clientX;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const nextDur = Math.max(0.5, Number((initialDur + dx / zoom).toFixed(2)));
      patchScene({ duration: nextDur }, sId);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const tickStep = zoom > 70 ? 1 : zoom > 35 ? 2 : 5;
  const ticks: number[] = [];
  for (let t = 0; t <= Math.ceil(total); t += tickStep) ticks.push(t);

  return (
    <div className="flex flex-col h-52 shrink-0 w-full min-w-0 overflow-hidden border-t border-[var(--border)] bg-[var(--bg-surface)] select-none">
      {/* Timeline Toolbar */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--border)] bg-[var(--bg-panel)] shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="xs" onClick={() => seek(0)} title="Go to start">
            <SkipBack className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="primary"
            size="xs"
            className="w-7 h-6.5 p-0"
            onClick={() => setPlaying((p) => !p)}
            title="Play / Pause (Space)"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </Button>
          <span className="font-mono-code text-[11.5px] text-[var(--text-primary)] px-2">
            {timecode(time, project.fps)} <span className="text-[var(--text-muted)]">/ {timecode(total, project.fps)}</span>
          </span>

          <div className="h-4 w-px bg-[var(--border)] mx-1" />

          <Button variant="ghost" size="xs" onClick={() => addScene()} title="Add scene">
            <Plus className="w-3.5 h-3.5" /> Scene
          </Button>
          <Button variant="ghost" size="xs" onClick={splitAtPlayhead} title="Split scene at playhead">
            <Scissors className="w-3.5 h-3.5" /> Split
          </Button>
          <Button variant="ghost" size="xs" onClick={() => duplicateScene(scene.id)} title="Duplicate active scene">
            <Copy className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={() =>
              confirmAction(`Delete scene "${scene.name}"?`, () => deleteScene(scene.id), "Delete")
            }
            title="Delete active scene"
          >
            <Trash2 className="w-3.5 h-3.5 text-[var(--rose)]" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant={snap ? "accent" : "ghost"}
            size="xs"
            onClick={() => setSnap((v) => !v)}
            title="Toggle snapping"
          >
            <Magnet className="w-3.5 h-3.5" /> Snap
          </Button>
          <Button variant="ghost" size="xs" onClick={toggleMarkerAtPlayhead} title="Add/remove marker at playhead">
            <Flag className="w-3.5 h-3.5" />
          </Button>
          <div className="h-4 w-px bg-[var(--border)] mx-1" />
          <Button variant="ghost" size="xs" onClick={() => setZoom((z) => Math.max(16, z - 12))}>
            <ZoomOut className="w-3.5 h-3.5" />
          </Button>
          <input
            type="range"
            min={16}
            max={120}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-20"
          />
          <Button variant="ghost" size="xs" onClick={() => setZoom((z) => Math.min(120, z + 12))}>
            <ZoomIn className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Tracks area */}
      <div className="flex flex-1 w-full min-w-0 min-h-0 overflow-hidden">
        {/* Track Labels */}
        <div className="w-32 shrink-0 border-r border-[var(--border)] bg-[var(--bg-panel)] flex flex-col">
          <div className="h-6 border-b border-[var(--border)] px-2.5 flex items-center text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Timeline
          </div>
          <div className="h-14 border-b border-[var(--border)] px-2.5 flex items-center text-[11px] font-medium text-[var(--text-secondary)]">
            Video / Scenes
          </div>
          <div className="h-8 border-b border-[var(--border)] px-2.5 flex items-center gap-1.5 text-[10.5px] text-[var(--text-muted)]">
            <MessageSquare className="w-3 h-3" /> Dialogue
          </div>
          <div className="flex-1 overflow-hidden">
            {project.audio.length > 0 ? (
              project.audio.slice(0, 3).map((cue) => (
                <div
                  key={cue.id}
                  className="h-8 border-b border-[var(--border)] px-2 flex items-center justify-between gap-1 text-[10.5px] text-[var(--text-secondary)]"
                >
                  <span className="truncate flex items-center gap-1">
                    <Music className="w-3 h-3 text-[var(--accent)] shrink-0" />
                    {cue.name}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      mutateProject((d) => ({
                        ...d,
                        audio: d.audio.map((c) => (c.id === cue.id ? { ...c, muted: !c.muted } : c)),
                      }))
                    }
                    className="p-0.5 hover:text-white cursor-pointer"
                    title={cue.muted ? "Unmute" : "Mute"}
                  >
                    {cue.muted ? (
                      <VolumeX className="w-3 h-3 text-[var(--rose)]" />
                    ) : (
                      <Volume2 className="w-3 h-3" />
                    )}
                  </button>
                </div>
              ))
            ) : (
              <div className="h-8 px-2.5 flex items-center gap-1.5 text-[10.5px] text-[var(--text-muted)]">
                <Music className="w-3 h-3" /> Audio (empty)
              </div>
            )}
          </div>
        </div>

        {/* Scrollable Ruler + Tracks */}
        <div ref={trackScrollRef} className="flex-1 overflow-x-auto overflow-y-auto relative bg-[var(--bg-app)]">
          <div className="relative" style={{ width: widthPx }}>
            {/* Ruler */}
            <div
              className="h-6 border-b border-[var(--border)] bg-[var(--bg-panel)] relative cursor-pointer"
              onPointerDown={(e) => {
                scrubFromClientX(e.clientX, e.currentTarget);
                const el = e.currentTarget;
                const onMove = (ev: PointerEvent) => scrubFromClientX(ev.clientX, el);
                const onUp = () => {
                  window.removeEventListener("pointermove", onMove);
                  window.removeEventListener("pointerup", onUp);
                };
                window.addEventListener("pointermove", onMove);
                window.addEventListener("pointerup", onUp);
              }}
            >
              {ticks.map((t) => (
                <div
                  key={t}
                  className="absolute top-0 bottom-0 border-l border-[var(--border-strong)]/60 pl-1 text-[9.5px] font-mono-code text-[var(--text-muted)] leading-5 pointer-events-none"
                  style={{ left: t * zoom }}
                >
                  {t}s
                </div>
              ))}
              {(project.markers || []).map((m, idx) => (
                <button
                  key={`${m}-${idx}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    seek(m);
                  }}
                  title={`Marker at ${m}s`}
                  className="absolute top-0 h-5 w-3 -ml-1.5 flex items-center justify-center text-[var(--amber)] cursor-pointer"
                  style={{ left: m * zoom }}
                >
                  <Flag className="w-3 h-3 fill-[var(--amber)]" />
                </button>
              ))}
            </div>

            {/* Video / Scenes Track */}
            <div className="h-14 border-b border-[var(--border)] relative">
              {project.scenes.map((sc, idx) => {
                const start = startOf(project, idx);
                const w = Math.max(36, sc.duration * zoom);
                const isActive = idx === sceneIndex;
                return (
                  <div
                    key={sc.id}
                    onClick={() => seek(start)}
                    style={{ left: start * zoom, width: w - 2 }}
                    className={`absolute top-1.5 bottom-1.5 rounded-md border overflow-hidden cursor-pointer transition-all flex flex-col justify-between p-1.5 ${
                      isActive
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_0_0_1px_rgba(139,92,246,0.35)]"
                        : "border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <span className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                        {idx + 1}. {sc.name}
                      </span>
                      <span className="text-[9.5px] font-mono-code text-[var(--text-muted)] shrink-0">
                        {sc.duration}s
                      </span>
                    </div>
                    <div className="flex items-center gap-1 overflow-hidden">
                      {sc.code && <Badge tone="emerald">code</Badge>}
                      {sc.transition !== "Cut" && <Badge tone="cyan">{sc.transition}</Badge>}
                      {sc.layers.slice(0, 2).map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            seek(start);
                            selectLayer(l.id);
                          }}
                          className={`px-1 py-0 rounded text-[9px] truncate cursor-pointer border ${
                            selectedLayerId === l.id
                              ? "bg-[var(--cyan-soft)] border-[var(--cyan)] text-[var(--cyan)]"
                              : "bg-black/30 border-white/10 text-[var(--text-secondary)]"
                          }`}
                        >
                          {l.name}
                        </button>
                      ))}
                    </div>
                    {/* Trim handle */}
                    <div
                      onPointerDown={(e) => startTrimDrag(e, sc.id, sc.duration)}
                      title="Drag to trim duration"
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[var(--accent)]/60"
                    />
                  </div>
                );
              })}
            </div>

            {/* Dialogue Track */}
            <div className="h-8 border-b border-[var(--border)] relative">
              {project.scenes.map((sc, idx) => {
                const start = startOf(project, idx);
                return (sc.dialogue || []).map((dl) => (
                  <div
                    key={dl.id}
                    onClick={() => seek(start + (dl.start || 0))}
                    title={`${dl.speaker}: ${dl.text}`}
                    style={{
                      left: (start + (dl.start || 0)) * zoom,
                      width: Math.max(48, Math.min(sc.duration - (dl.start || 0), 3) * zoom),
                    }}
                    className="absolute top-1 bottom-1 rounded bg-teal-500/20 border border-teal-400/40 px-1.5 flex items-center text-[10px] text-teal-200 truncate cursor-pointer"
                  >
                    {dl.speaker}: {dl.text}
                  </div>
                ));
              })}
            </div>

            {/* Audio Tracks */}
            <div>
              {project.audio.slice(0, 3).map((cue) => {
                const off = cueOffset(project, cue);
                const isSolo = soloCueId === cue.id;
                return (
                  <div key={cue.id} className="h-8 border-b border-[var(--border)] relative">
                    <div
                      onClick={() => setSoloCueId(isSolo ? "" : cue.id)}
                      title={`Click to ${isSolo ? "unsolo" : "solo"} "${cue.name}"`}
                      style={{ left: off * zoom, width: Math.max(40, cue.duration * zoom) }}
                      className={`absolute top-1 bottom-1 rounded px-2 flex items-center gap-1.5 text-[10px] truncate cursor-pointer border ${
                        cue.muted
                          ? "bg-[var(--bg-elevated)]/40 border-[var(--border)] text-[var(--text-muted)] line-through"
                          : isSolo
                            ? "bg-[var(--amber-soft)] border-[var(--amber)] text-[var(--amber)]"
                            : "bg-indigo-500/22 border-indigo-400/45 text-indigo-200"
                      }`}
                    >
                      {cue.code && <span className="font-mono-code text-[9px] text-[var(--cyan)]">score()</span>}
                      <span className="truncate">{cue.name}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Playhead */}
            <div
              className="absolute top-0 bottom-0 w-px bg-[var(--cyan)] pointer-events-none z-20 shadow-[0_0_8px_rgba(34,211,238,0.8)]"
              style={{ left: time * zoom }}
            >
              <div className="w-2.5 h-2.5 -ml-[4.5px] rounded-b-sm bg-[var(--cyan)]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
