import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clapperboard,
  Copy,
  Film,
  Loader2,
  Play,
  RefreshCw,
  Rocket,
  Sparkles,
  Wand2,
  AlertCircle,
} from "lucide-react";
import type { BackendChoice, DialogueLine, Scene } from "../types";
import { useStudio } from "../store/studioStore";
import { api } from "../lib/api";
import {
  clock,
  copyText,
  emitToast,
  extractPythonCode,
  lengthOf,
  newScene,
  uid,
} from "../lib/utils";
import { BackendPicker } from "../components/BackendPicker";
import { Badge, Button, Checkbox, Input, SelectField, Spinner, Textarea } from "../components/ui";

type StepStatus = "idle" | "running" | "done" | "error";

type AutoStep = {
  id: string;
  label: string;
  status: StepStatus;
  detail: string;
};

export function AutomationView() {
  const {
    project,
    elements,
    patchProject,
    mutateProject,
    refreshJobs,
    setActiveTab,
    activeBackendChoice,
  } = useStudio();

  const [mode, setMode] = useState<"automated" | "prompt-builder">("automated");
  const [storyIdea, setStoryIdea] = useState("");
  const [sceneCount, setSceneCount] = useState(Math.max(1, project.scenes.length));
  const [choice, setChoice] = useState<BackendChoice>({ providerId: "", toolId: "", model: "" });
  const [includeDialogue, setIncludeDialogue] = useState(true);
  const [includeRender, setIncludeRender] = useState(false);

  const [selectedStyleIds, setSelectedStyleIds] = useState<string[]>([]);
  const [selectedCharIds, setSelectedCharIds] = useState<string[]>([]);
  const [selectedAnimIds, setSelectedAnimIds] = useState<string[]>([]);
  const [selectedFxIds, setSelectedFxIds] = useState<string[]>([]);

  const [masterPrompt, setMasterPrompt] = useState("");
  const [promptLoading, setPromptLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState<AutoStep[]>([
    { id: "prompt", label: "Assemble master video prompt & selections", status: "idle", detail: "" },
    { id: "scenes", label: "Generate Python draw() code for each scene", status: "idle", detail: "" },
    { id: "dialogue", label: "Generate per-scene spoken dialogue", status: "idle", detail: "" },
    { id: "validate", label: "Validate project schema & limits", status: "idle", detail: "" },
    { id: "render", label: "Queue FFmpeg render job (MP4)", status: "idle", detail: "" },
  ]);

  const styles = useMemo(() => elements.filter((e) => e.kind === "style"), [elements]);
  const chars = useMemo(() => elements.filter((e) => e.kind === "character"), [elements]);
  const anims = useMemo(() => elements.filter((e) => e.kind === "animation"), [elements]);
  const fxs = useMemo(() => elements.filter((e) => e.kind === "effect"), [elements]);

  const toggleId = (list: string[], id: string, set: (v: string[]) => void) => {
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const buildMasterPrompt = async () => {
    setPromptLoading(true);
    try {
      const selSummary = [
        storyIdea.trim() ? `Video concept: ${storyIdea.trim()}` : "",
        selectedStyleIds.length
          ? `Selected styles: ${selectedStyleIds
              .map((id) => styles.find((s) => s.id === id)?.name)
              .filter(Boolean)
              .join(", ")}`
          : "",
        selectedCharIds.length
          ? `Selected characters: ${selectedCharIds
              .map((id) => chars.find((c) => c.id === id)?.name)
              .filter(Boolean)
              .join(", ")}`
          : "",
        selectedAnimIds.length
          ? `Selected animations: ${selectedAnimIds
              .map((id) => anims.find((a) => a.id === id)?.name)
              .filter(Boolean)
              .join(", ")}`
          : "",
        selectedFxIds.length
          ? `Selected effects: ${selectedFxIds
              .map((id) => fxs.find((f) => f.id === id)?.name)
              .filter(Boolean)
              .join(", ")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      const res = await api.promptMaster(project, selSummary);
      setMasterPrompt(res.prompt);
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setPromptLoading(false);
    }
  };

  useEffect(() => {
    buildMasterPrompt();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);

  const updateStep = (id: string, status: StepStatus, detail = "") => {
    setSteps((prev) => prev.map((st) => (st.id === id ? { ...st, status, detail } : st)));
  };

  const runFullAutomation = async () => {
    const backend = choice.providerId || choice.toolId ? choice : activeBackendChoice("video");
    if (!backend.providerId && !backend.toolId) {
      emitToast("Connect an API provider or CLI tool (Codex / Antigravity / OpenCode) first.", "error");
      return;
    }

    setRunning(true);
    setSteps((prev) => prev.map((s) => ({ ...s, status: "idle", detail: "" })));

    try {
      // Step 1: Ensure scene count matches requested & build prompt
      updateStep("prompt", "running", "Building master context…");
      let workingScenes: Scene[] = [...project.scenes];
      while (workingScenes.length < sceneCount) {
        workingScenes.push(newScene(`Scene ${workingScenes.length + 1}`, 5));
      }
      const nextProject = { ...project, scenes: workingScenes.slice(0, sceneCount) };
      const pRes = await api.promptMaster(nextProject, storyIdea.trim());
      setMasterPrompt(pRes.prompt);
      updateStep("prompt", "done", `${nextProject.scenes.length} scenes queued`);

      // Step 2: Generate Python draw() code for each scene
      updateStep("scenes", "running", `0/${nextProject.scenes.length} scenes generated…`);
      const styleNames = selectedStyleIds
        .map((id) => styles.find((s) => s.id === id)?.name)
        .filter(Boolean)
        .join(", ");
      const charNames = selectedCharIds
        .map((id) => chars.find((c) => c.id === id)?.name)
        .filter(Boolean)
        .join(", ");

      const updatedScenes: Scene[] = [];
      for (let i = 0; i < nextProject.scenes.length; i++) {
        const sc = nextProject.scenes[i];
        updateStep("scenes", "running", `Generating scene ${i + 1}/${nextProject.scenes.length}: ${sc.name}…`);
        const scPrompt = await api.promptScene(
          nextProject,
          sc.id,
          [
            storyIdea.trim() || `Create a compelling motion graphics frame for scene ${i + 1}.`,
            styleNames ? `Art styles: ${styleNames}` : "",
            charNames ? `Characters: ${charNames}` : "",
            `Scene index ${i + 1} of ${nextProject.scenes.length}.`,
          ]
            .filter(Boolean)
            .join("\n"),
        );
        const gen = await api.aiGenerate({
          stage: "scene",
          prompt: scPrompt.prompt,
          backend: backend.toolId && !backend.providerId ? "tool" : "provider",
          providerId: backend.providerId || undefined,
          toolId: backend.toolId || undefined,
          model: backend.model || undefined,
        });
        const code = extractPythonCode(gen.text || "");
        updatedScenes.push({ ...sc, code, prompt: storyIdea.trim() || sc.prompt });
      }
      updateStep("scenes", "done", `Generated ${updatedScenes.length} scene programs`);

      // Step 3: Dialogue generation
      let finalScenes = updatedScenes;
      if (includeDialogue) {
        updateStep("dialogue", "running", "Generating spoken dialogue lines…");
        const dScenes: Scene[] = [];
        const tempProj = { ...nextProject, scenes: updatedScenes };
        for (let i = 0; i < updatedScenes.length; i++) {
          const sc = updatedScenes[i];
          try {
            const dlg = await api.aiGenerateDialogue({
              project: tempProj,
              sceneId: sc.id,
              instructions: storyIdea.trim() || undefined,
              backend: backend.toolId && !backend.providerId ? "tool" : "provider",
              providerId: backend.providerId || undefined,
              toolId: backend.toolId || undefined,
              model: backend.model || undefined,
            });
            const lines: DialogueLine[] = (dlg.lines || []).map((r) => ({
              id: uid(),
              speaker: r.speaker || "Narrator",
              text: r.text || "",
              direction: r.direction || "",
              start: Number(r.start) || 0,
              voice: "",
            }));
            dScenes.push({ ...sc, dialogue: lines.length ? lines : sc.dialogue });
          } catch {
            dScenes.push(sc);
          }
        }
        finalScenes = dScenes;
        updateStep("dialogue", "done", "Dialogue attached to scenes");
      } else {
        updateStep("dialogue", "done", "Skipped (disabled)");
      }

      // Step 4: Validate & commit to project
      updateStep("validate", "running", "Validating project schema…");
      const finalProject = { ...nextProject, scenes: finalScenes };
      const val = await api.validate(finalProject);
      mutateProject(() => finalProject);
      updateStep(
        "validate",
        "done",
        val.warnings.length ? `Valid with ${val.warnings.length} warning(s)` : "Schema clean — saved to project",
      );

      // Step 5: Optional FFmpeg render
      if (includeRender) {
        updateStep("render", "running", "Queuing MP4 render…");
        const job = await api.queueJob(finalProject, "");
        await refreshJobs();
        updateStep("render", "done", `Queued render job ${job.id.slice(0, 8)}`);
      } else {
        updateStep("render", "done", "Ready — open Studio to preview or export");
      }

      emitToast("Full video automation finished!", "success");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setSteps((prev) =>
        prev.map((st) => (st.status === "running" ? { ...st, status: "error", detail: msg } : st)),
      );
      emitToast(msg, "error");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-[var(--bg-app)]">
      {/* LEFT: Selections & Automation Controls */}
      <aside className="w-[420px] shrink-0 border-r border-[var(--border)] bg-[var(--bg-surface)] flex flex-col min-h-0">
        <div className="p-4 border-b border-[var(--border)] bg-[var(--bg-panel)] flex flex-col gap-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                {mode === "automated" ? "Whole Video Automation" : "Video Prompt Builder"}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Pick elements, assemble master prompt, and automate full video creation.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border)]">
            <button
              type="button"
              onClick={() => setMode("automated")}
              className={`py-1.5 rounded-md text-[11.5px] font-medium cursor-pointer transition-colors ${
                mode === "automated"
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Automated Mode
            </button>
            <button
              type="button"
              onClick={() => setMode("prompt-builder")}
              className={`py-1.5 rounded-md text-[11.5px] font-medium cursor-pointer transition-colors ${
                mode === "prompt-builder"
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Prompt Builder Only
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 flex flex-col gap-4">
          <Textarea
            label="Video concept / story / goal"
            rows={4}
            value={storyIdea}
            onChange={(e) => setStoryIdea(e.target.value)}
            placeholder="Describe your video: e.g., A 30-second kinetic motion graphic explaining how solar panels work, featuring a cute glowing mascot, crisp Swiss typography, and an upbeat lo-fi soundtrack…"
          />

          <div className="grid grid-cols-3 gap-2">
            <Input
              label="Scenes"
              type="number"
              min={1}
              max={16}
              value={sceneCount}
              onChange={(e) => setSceneCount(Math.max(1, Math.min(16, Number(e.target.value))))}
            />
            <SelectField
              label="Format"
              value={`${project.width}x${project.height}`}
              options={[
                ["1280x720", "16:9 HD"],
                ["1920x1080", "16:9 FHD"],
                ["1080x1920", "9:16 Vertical"],
                ["1080x1080", "1:1 Square"],
              ]}
              onChange={(val) => {
                const [w, h] = val.split("x").map(Number);
                patchProject({ width: w, height: h });
              }}
            />
            <SelectField
              label="FPS"
              value={String(project.fps)}
              options={[
                ["24", "24 fps"],
                ["30", "30 fps"],
                ["60", "60 fps"],
              ]}
              onChange={(v) => patchProject({ fps: Number(v) })}
            />
          </div>

          {/* Element selection chips */}
          <div className="flex flex-col gap-3">
            <ChipSelector
              title="Art Styles"
              items={styles.map((s) => ({ id: s.id, name: s.name }))}
              selected={selectedStyleIds}
              onToggle={(id) => toggleId(selectedStyleIds, id, setSelectedStyleIds)}
              tone="cyan"
            />
            <ChipSelector
              title="Characters"
              items={chars.map((c) => ({ id: c.id, name: c.name }))}
              selected={selectedCharIds}
              onToggle={(id) => toggleId(selectedCharIds, id, setSelectedCharIds)}
              tone="accent"
            />
            <ChipSelector
              title="Animations"
              items={anims.map((a) => ({ id: a.id, name: a.name }))}
              selected={selectedAnimIds}
              onToggle={(id) => toggleId(selectedAnimIds, id, setSelectedAnimIds)}
              tone="emerald"
            />
            <ChipSelector
              title="Effects"
              items={fxs.map((f) => ({ id: f.id, name: f.name }))}
              selected={selectedFxIds}
              onToggle={(id) => toggleId(selectedFxIds, id, setSelectedFxIds)}
              tone="rose"
            />
          </div>

          {mode === "automated" && (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-semibold text-[var(--text-primary)]">AI / CLI Engine</span>
                <BackendPicker stage="video" value={choice} onChange={setChoice} compact />
              </div>
              <Checkbox
                label="Generate per-scene dialogue automatically"
                checked={includeDialogue}
                onChange={setIncludeDialogue}
              />
              <Checkbox
                label="Auto-queue FFmpeg MP4 render when finished"
                checked={includeRender}
                onChange={setIncludeRender}
              />
            </div>
          )}
        </div>

        <div className="p-3 border-t border-[var(--border)] bg-[var(--bg-panel)] flex gap-2 shrink-0">
          <Button variant="subtle" size="md" onClick={buildMasterPrompt} disabled={promptLoading}>
            {promptLoading ? <Spinner className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />}
            Refresh Prompt
          </Button>
          {mode === "automated" ? (
            <Button
              variant="primary"
              size="md"
              className="flex-1"
              onClick={runFullAutomation}
              disabled={running}
            >
              {running ? <Spinner className="w-4 h-4 text-white" /> : <Rocket className="w-4 h-4" />}
              {running ? "Automating…" : "Run Full Video Automation"}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="md"
              className="flex-1"
              onClick={() => {
                copyText(masterPrompt);
                emitToast("Master video prompt copied!", "success");
              }}
            >
              <Copy className="w-4 h-4" /> Copy Master Prompt
            </Button>
          )}
        </div>
      </aside>

      {/* RIGHT: Live Pipeline Status + Master Video Prompt */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 p-4 gap-4 overflow-auto">
        {/* Project stats bar */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 shrink-0">
          <StatCard label="Project" value={project.name} />
          <StatCard label="Duration" value={clock(lengthOf(project))} />
          <StatCard label="Scenes" value={`${project.scenes.length} scenes`} />
          <StatCard label="Format" value={`${project.width}×${project.height} · ${project.fps}fps`} />
        </div>

        {/* Automation pipeline progress tracker */}
        {mode === "automated" && (
          <section className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-[var(--cyan)]" /> Automation Pipeline
              </h3>
              <div className="flex gap-1.5">
                <Button variant="ghost" size="xs" onClick={() => setActiveTab("studio")}>
                  <Clapperboard className="w-3.5 h-3.5" /> Open in Studio
                </Button>
                <Button variant="ghost" size="xs" onClick={() => setActiveTab("renders")}>
                  <Film className="w-3.5 h-3.5" /> View Renders
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {steps.map((st, idx) => (
                <div
                  key={st.id}
                  className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-[12px] ${
                    st.status === "running"
                      ? "bg-[var(--accent-soft)] border-[var(--accent)]/50"
                      : st.status === "done"
                        ? "bg-[var(--emerald-soft)]/50 border-[var(--emerald)]/30"
                        : st.status === "error"
                          ? "bg-[var(--rose-soft)] border-[var(--rose)]/45"
                          : "bg-[var(--bg-panel)] border-[var(--border)]"
                  }`}
                >
                  <div className="w-5 h-5 flex items-center justify-center shrink-0">
                    {st.status === "running" ? (
                      <Loader2 className="w-4 h-4 animate-spin-slow text-[var(--accent)]" />
                    ) : st.status === "done" ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--emerald)]" />
                    ) : st.status === "error" ? (
                      <AlertCircle className="w-4 h-4 text-[var(--rose)]" />
                    ) : (
                      <span className="text-[11px] font-mono-code text-[var(--text-muted)]">{idx + 1}</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-[var(--text-primary)]">{st.label}</div>
                    {st.detail && <div className="text-[10.5px] text-[var(--text-muted)] truncate">{st.detail}</div>}
                  </div>
                  <Badge
                    tone={
                      st.status === "done"
                        ? "emerald"
                        : st.status === "running"
                          ? "accent"
                          : st.status === "error"
                            ? "rose"
                            : "neutral"
                    }
                  >
                    {st.status}
                  </Badge>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Editable Master Video Prompt */}
        <section className="flex-1 flex flex-col min-h-[280px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border)] bg-[var(--bg-panel)]">
            <div>
              <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">Master Video Prompt</h3>
              <p className="text-[10.5px] text-[var(--text-muted)]">
                Complete editable specification with all selected styles, characters, animations, scenes & code contract.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button variant="subtle" size="xs" onClick={buildMasterPrompt} disabled={promptLoading}>
                <RefreshCw className="w-3 h-3" /> Rebuild
              </Button>
              <Button
                variant="primary"
                size="xs"
                onClick={() => {
                  copyText(masterPrompt);
                  emitToast("Master prompt copied to clipboard", "success");
                }}
              >
                <Copy className="w-3 h-3" /> Copy
              </Button>
            </div>
          </div>
          <textarea
            value={masterPrompt}
            onChange={(e) => setMasterPrompt(e.target.value)}
            className="flex-1 w-full bg-[var(--bg-input)] p-4 text-[12px] font-mono-code text-[var(--text-primary)] leading-relaxed focus:outline-none resize-none"
            placeholder="Assembling master video prompt…"
          />
        </section>

        {/* Quick tip */}
        <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
          <Play className="w-3.5 h-3.5 text-[var(--accent)]" />
          Tip: You can also run full automated flows from the terminal with <code className="font-mono-code text-[var(--text-secondary)]">python -m api.cli fullflow spec.json --render --wait</code>.
        </div>
      </main>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-2.5">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{label}</div>
      <div className="text-[13px] font-semibold text-[var(--text-primary)] truncate mt-0.5">{value}</div>
    </div>
  );
}

function ChipSelector({
  title,
  items,
  selected,
  onToggle,
  tone,
}: {
  title: string;
  items: { id: string; name: string }[];
  selected: string[];
  onToggle: (id: string) => void;
  tone: "cyan" | "accent" | "emerald" | "rose";
}) {
  const activeCls =
    tone === "cyan"
      ? "bg-[var(--cyan-soft)] border-[var(--cyan)]/50 text-[var(--cyan)]"
      : tone === "emerald"
        ? "bg-[var(--emerald-soft)] border-[var(--emerald)]/50 text-[var(--emerald)]"
        : tone === "rose"
          ? "bg-[var(--rose-soft)] border-[var(--rose)]/50 text-[var(--rose)]"
          : "bg-[var(--accent-soft)] border-[var(--accent)]/50 text-[#c4b5fd]";

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-[var(--text-secondary)]">{title}</span>
        <span className="text-[var(--text-muted)]">{selected.length} selected</span>
      </div>
      <div className="flex flex-wrap gap-1 max-h-24 overflow-auto">
        {items.slice(0, 18).map((item) => {
          const active = selected.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onToggle(item.id)}
              className={`px-2 py-0.5 rounded-md border text-[10.5px] cursor-pointer transition-colors ${
                active
                  ? activeCls
                  : "bg-[var(--bg-panel)] border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {item.name}
            </button>
          );
        })}
        {items.length === 0 && <span className="text-[11px] text-[var(--text-muted)]">None loaded yet</span>}
      </div>
    </div>
  );
}
