import { useState } from "react";
import { Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import type { BackendChoice, DialogueLine } from "../../types";
import { useStudio } from "../../store/studioStore";
import { api } from "../../lib/api";
import { emitToast, newDialogueLine, uid } from "../../lib/utils";
import { BackendPicker } from "../../components/BackendPicker";
import { Button, Input, SelectField, Spinner, Textarea } from "../../components/ui";

export function DialogueEditor() {
  const { project, scene, sceneIndex, patchScene, patchProject, health, seek } = useStudio();
  const [instructions, setInstructions] = useState("");
  const [choice, setChoice] = useState<BackendChoice>({ providerId: "", toolId: "", model: "" });
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<DialogueLine[]>([]);

  const lines = scene.dialogue || [];

  const updateLine = (id: string, patch: Partial<DialogueLine>) => {
    patchScene({ dialogue: lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  };

  const addLine = () => {
    const nextStart = lines.length ? Math.min(scene.duration, (lines[lines.length - 1].start || 0) + 2) : 0;
    patchScene({ dialogue: [...lines, newDialogueLine("", "Narrator", Number(nextStart.toFixed(1)))] });
  };

  const generateWithAi = async () => {
    setBusy(true);
    try {
      const res = await api.aiGenerateDialogue({
        project,
        sceneId: scene.id,
        instructions: instructions.trim() || undefined,
        backend: choice.toolId && !choice.providerId ? "tool" : "provider",
        providerId: choice.providerId || undefined,
        toolId: choice.toolId || undefined,
        model: choice.model || undefined,
      });
      const proposed: DialogueLine[] = (res.lines || []).map((r) => ({
        id: uid(),
        speaker: r.speaker || "Narrator",
        text: r.text || "",
        direction: r.direction || "",
        start: Number(r.start) || 0,
        voice: "",
      }));
      if (!proposed.length) {
        emitToast("AI returned no dialogue lines. Try refining instructions.", "error");
        return;
      }
      setSuggestions(proposed);
      emitToast(`Generated ${proposed.length} dialogue lines — review below`, "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const voiceOptions: [string, string][] = [
    ["", "System default voice"],
    ...health.voices.map((v): [string, string] => [v, v]),
  ];

  return (
    <div className="flex flex-col gap-3">
      {/* Scene switcher + narration global toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
        <div className="flex items-center gap-1.5 flex-wrap">
          {project.scenes.map((sc, idx) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => {
                let t = 0;
                for (let j = 0; j < idx; j++) t += project.scenes[j].duration;
                seek(t);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer border transition-colors ${
                idx === sceneIndex
                  ? "bg-[var(--accent-soft)] border-[var(--accent)]/50 text-[#c4b5fd]"
                  : "bg-[var(--bg-elevated)] border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {idx + 1}. {sc.name} ({(sc.dialogue || []).length})
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-[11.5px]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={project.speech}
              onChange={(e) => patchProject({ speech: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            TTS Speech
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={project.captions}
              onChange={(e) => patchProject({ captions: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            Burn-in Captions
          </label>
        </div>
      </div>

      {/* Global voice select */}
      <div className="grid grid-cols-2 gap-2">
        <SelectField
          label="Project Narration Voice"
          value={project.voice}
          options={voiceOptions}
          onChange={(v) => patchProject({ voice: v })}
        />
        <Input
          label={`Scene ${sceneIndex + 1} Caption`}
          value={scene.caption}
          onChange={(e) => patchScene({ caption: e.target.value })}
          placeholder="On-screen subtitle text…"
        />
      </div>

      {/* AI Dialogue Generator */}
      <div className="rounded-lg border border-[var(--accent)]/30 bg-[var(--bg-panel)] p-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11.5px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" /> AI Dialogue Generator (Scene {sceneIndex + 1})
          </span>
          <BackendPicker stage="dialogue" value={choice} onChange={setChoice} compact />
        </div>
        <div className="flex gap-2">
          <div className="flex-1">
            <Input
              placeholder="Tone & direction (e.g. playful, documentary, crisp 10-second intro)…"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </div>
          <Button variant="primary" size="sm" onClick={generateWithAi} disabled={busy}>
            {busy ? <Spinner className="w-3.5 h-3.5 text-white" /> : <Wand2 className="w-3.5 h-3.5" />}
            Generate Lines
          </Button>
        </div>
        {suggestions.length > 0 && (
          <div className="rounded-md border border-[var(--cyan)]/35 bg-[var(--cyan-soft)]/40 p-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[var(--cyan)]">
                Proposed ({suggestions.length} lines)
              </span>
              <div className="flex gap-1.5">
                <Button variant="ghost" size="xs" onClick={() => setSuggestions([])}>
                  Discard
                </Button>
                <Button
                  variant="accent"
                  size="xs"
                  onClick={() => {
                    patchScene({ dialogue: [...lines, ...suggestions] });
                    setSuggestions([]);
                    emitToast("Appended generated dialogue lines", "success");
                  }}
                >
                  Append
                </Button>
                <Button
                  variant="primary"
                  size="xs"
                  onClick={() => {
                    patchScene({ dialogue: suggestions });
                    setSuggestions([]);
                    emitToast("Replaced scene dialogue lines", "success");
                  }}
                >
                  Replace
                </Button>
              </div>
            </div>
            {suggestions.map((l) => (
              <div key={l.id} className="text-[11px] bg-black/25 rounded px-2 py-1">
                <strong className="text-[var(--text-primary)]">{l.speaker}</strong>{" "}
                <span className="text-[var(--text-muted)]">@{l.start}s ({l.direction}):</span> {l.text}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Lines Table */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-semibold text-[var(--text-secondary)]">
            Spoken Lines ({lines.length}) · Scene duration {scene.duration}s
          </span>
          <Button variant="accent" size="xs" onClick={addLine}>
            <Plus className="w-3 h-3" /> Add Line
          </Button>
        </div>

        {lines.map((dl) => (
          <div
            key={dl.id}
            className="rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-2.5 flex flex-col gap-2"
          >
            <div className="grid grid-cols-[1fr_1fr_80px_auto] gap-2 items-end">
              <Input
                label="Speaker"
                value={dl.speaker}
                onChange={(e) => updateLine(dl.id, { speaker: e.target.value })}
              />
              <Input
                label="Voice direction"
                placeholder="warm, energetic, slow…"
                value={dl.direction}
                onChange={(e) => updateLine(dl.id, { direction: e.target.value })}
              />
              <Input
                label="Start (s)"
                type="number"
                step={0.5}
                min={0}
                value={dl.start}
                onChange={(e) => updateLine(dl.id, { start: Number(e.target.value) })}
              />
              <Button
                variant="danger"
                size="xs"
                className="h-8 w-8 p-0"
                onClick={() => patchScene({ dialogue: lines.filter((x) => x.id !== dl.id) })}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
            <Textarea
              label="Spoken text"
              rows={2}
              value={dl.text}
              onChange={(e) => updateLine(dl.id, { text: e.target.value })}
            />
          </div>
        ))}
        {lines.length === 0 && (
          <div className="text-center py-6 text-[11.5px] text-[var(--text-muted)] border border-dashed border-[var(--border)] rounded-lg">
            No dialogue lines in this scene yet. Add one manually or generate with AI.
          </div>
        )}
      </div>
    </div>
  );
}
