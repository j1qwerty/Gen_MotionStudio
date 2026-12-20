import { useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Frame,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useStudio } from "../store/studioStore";
import { clock, startOf } from "../lib/utils";
import { AudioCuePlayer, ScenePreview } from "../components/ScenePreview";
import { Button, Badge } from "../components/ui";
import { InsertDrawer } from "./studio/InsertDrawer";
import { Inspector } from "./studio/Inspector";
import { Timeline } from "./studio/Timeline";

export function StudioView() {
  const {
    project,
    scene,
    sceneIndex,
    time,
    seek,
    playing,
    setPlaying,
    loop,
    setLoop,
    muted,
    setMuted,
    soloCueId,
    previewQuality,
    setPreviewQuality,
    selectedLayerId,
    selectLayer,
    patchLayer,
  } = useStudio();

  const [safeGuides, setSafeGuides] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  const sceneStart = startOf(project, sceneIndex);
  const localTime = Math.max(0, Math.min(scene.duration, time - sceneStart));

  const goPrevScene = () => {
    if (sceneIndex > 0) seek(startOf(project, sceneIndex - 1));
  };
  const goNextScene = () => {
    if (sceneIndex < project.scenes.length - 1) seek(startOf(project, sceneIndex + 1));
  };

  return (
    <div className="flex flex-col flex-1 w-full min-w-0 min-h-0 overflow-hidden">
      {/* Main 3-pane editor */}
      <div className="flex flex-1 w-full min-w-0 min-h-0 overflow-hidden">
        <InsertDrawer />

        {/* Center Stage */}
        <section className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-studio-grid">
          {/* Stage Canvas Area */}
          <div ref={stageRef} className="flex-1 flex items-center justify-center p-4 min-w-0 min-h-0 overflow-hidden">
            <div className="w-full h-full max-w-[920px] min-w-0 flex items-center justify-center">
              <ScenePreview
                project={project}
                scene={scene}
                time={localTime}
                playing={playing}
                safeGuides={safeGuides}
                quality={previewQuality}
                selectedLayerId={selectedLayerId}
                onSelectLayer={selectLayer}
                onMoveLayer={(id, x, y) => patchLayer({ x, y }, id)}
              />
            </div>
          </div>

          {/* Stage Control Strip */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-[var(--border)] bg-[var(--bg-panel)]/95 shrink-0 overflow-x-auto">
            <div className="flex items-center gap-2 min-w-0">
              <Badge tone="accent">
                Scene {sceneIndex + 1}/{project.scenes.length}
              </Badge>
              <span className="text-[12px] font-medium text-[var(--text-primary)] truncate">{scene.name}</span>
              <span className="text-[11px] font-mono-code text-[var(--text-muted)]">
                {project.width}×{project.height} · {project.fps}fps
              </span>
            </div>

            <div className="flex items-center gap-1">
              <Button variant="ghost" size="xs" onClick={goPrevScene} disabled={sceneIndex <= 0} title="Previous scene">
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Button
                variant="primary"
                size="xs"
                className="w-8 h-7 p-0"
                onClick={() => setPlaying((p) => !p)}
                title="Play / Pause (Space)"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={goNextScene}
                disabled={sceneIndex >= project.scenes.length - 1}
                title="Next scene"
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
              <span className="text-[11px] font-mono-code text-[var(--text-secondary)] px-2">
                {clock(localTime)} / {clock(scene.duration)}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <Button
                variant={previewQuality === "fast" ? "accent" : "ghost"}
                size="xs"
                onClick={() => setPreviewQuality(previewQuality === "fast" ? "accurate" : "fast")}
                title="Toggle fast/accurate preview sampling"
              >
                {previewQuality === "fast" ? "Fast" : "HQ"}
              </Button>
              <Button
                variant={safeGuides ? "accent" : "ghost"}
                size="xs"
                onClick={() => setSafeGuides((s) => !s)}
                title="Safe area guides"
              >
                <Frame className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant={loop ? "accent" : "ghost"}
                size="xs"
                onClick={() => setLoop(!loop)}
                title="Loop playback"
              >
                <Repeat className="w-3.5 h-3.5" />
              </Button>
              <Button variant="ghost" size="xs" onClick={() => setMuted(!muted)} title="Mute audio">
                {muted ? <VolumeX className="w-3.5 h-3.5 text-[var(--rose)]" /> : <Volume2 className="w-3.5 h-3.5" />}
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => stageRef.current?.requestFullscreen?.()}
                title="Fullscreen stage"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* Invisible audio players for active timeline cues */}
          {project.audio
            .filter((c) => (c.code || c.src) && (!soloCueId || c.id === soloCueId))
            .map((cue) => (
              <AudioCuePlayer
                key={cue.id}
                project={project}
                cue={cue}
                time={time}
                playing={playing}
                muted={muted}
              />
            ))}
        </section>

        <Inspector />
      </div>

      {/* Multi-track Video Timeline */}
      <Timeline />
    </div>
  );
}
