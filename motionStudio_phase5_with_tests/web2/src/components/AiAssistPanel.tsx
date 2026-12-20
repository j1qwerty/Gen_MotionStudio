import { useState } from "react";
import {
  Check,
  Copy,
  Play,
  RotateCcw,
  Sparkles,
  Wand2,
  AlertCircle,
  Eye,
} from "lucide-react";
import type { BackendChoice, ElementKind } from "../types";
import { api } from "../lib/api";
import {
  codeKindForElement,
  copyText,
  emitToast,
  extractPythonCode,
  stageForKind,
} from "../lib/utils";
import { BackendPicker } from "./BackendPicker";
import { DiffView } from "./DiffView";
import { ElementStage } from "./ElementStage";
import { Button, Spinner, Textarea } from "./ui";

const QUICK_IDEAS: Partial<Record<ElementKind, string[]>> = {
  character: [
    "Cute floating lantern fox with blinking eyes and glowing tail",
    "Sleek cyberpunk robot mascot waving with animated visor",
    "Friendly geometric owl that nods and flaps wings softly",
  ],
  scene: [
    "Bold kinetic typography intro with staggered cards & spring pop",
    "Data dashboard reveal with rising bars and glowing highlights",
    "Sunset mountain parallax with drifting clouds and soft title",
  ],
  style: [
    "Editorial cream paper collage with subtle grain and warm accents",
    "Neon synthwave grid with horizon glow and crisp vector lines",
    "Minimalist Swiss design with bold geometric shapes and high contrast",
  ],
  animation: [
    "Snappy elastic pop-in with gentle overshoot and settle",
    "Organic floating idle bob with tiny rotation sway",
    "Energetic slide-in from left with tilt momentum",
  ],
  effect: [
    "Soft floating bokeh dust particles drifting upward",
    "Pulsing concentric energy rings radiating from center",
    "Sparkling confetti burst with swirling motion",
  ],
  sound: [
    "Upbeat lo-fi synth arpeggio in C major, warm and airy",
    "Curious pizzicato mystery motif with gentle bass pulse",
    "Bright cinematic reveal chime chord progression",
  ],
  snippet: [
    "Reusable glassmorphism callout badge helper function",
    "Animated progress pill with eased fill and percentage text",
    "Spring-animated checkmark icon helper",
  ],
};

export function AiAssistPanel({
  kind,
  name,
  promptText,
  currentCode,
  onApplyCode,
  onApplyAsNewVersion,
}: {
  kind: ElementKind;
  name: string;
  promptText: string;
  currentCode: string;
  onApplyCode: (code: string) => void;
  onApplyAsNewVersion?: (code: string, label: string) => void;
}) {
  const stage = stageForKind(kind);
  const [choice, setChoice] = useState<BackendChoice>({ providerId: "", toolId: "", model: "" });
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rawReply, setRawReply] = useState("");
  const [candidateCode, setCandidateCode] = useState("");
  const [meta, setMeta] = useState("");
  const [showPreview, setShowPreview] = useState(true);
  const [manualPaste, setManualPaste] = useState("");
  const [showManual, setShowManual] = useState(false);

  const runGenerate = async () => {
    if (!choice.providerId && !choice.toolId) {
      setError("Connect or select an API provider or CLI tool (Codex, Antigravity, OpenCode…) first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await api.aiGenerate({
        stage,
        prompt: promptText,
        instructions: instructions.trim() || undefined,
        backend: choice.toolId && !choice.providerId ? "tool" : "provider",
        providerId: choice.providerId || undefined,
        toolId: choice.toolId || undefined,
        model: choice.model || undefined,
      });
      const extracted = extractPythonCode(res.text || "");
      setRawReply(res.text || "");
      setCandidateCode(extracted);
      const who = res.tool || res.provider || res.backend;
      setMeta(`${who}${res.model ? ` · ${res.model}` : ""} · ${Math.round(res.elapsed_ms)} ms`);
      emitToast("AI generation ready — review preview & diff before applying", "success");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      emitToast(msg, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleValidateManual = () => {
    const extracted = extractPythonCode(manualPaste);
    if (!extracted.trim()) {
      setError("Paste Python code first.");
      return;
    }
    setError("");
    setCandidateCode(extracted);
    setMeta("Imported manually");
    setShowManual(false);
    emitToast("Imported code ready for preview & diff", "success");
  };

  const ideas = QUICK_IDEAS[kind] ?? [];
  const expectedKind = codeKindForElement(kind);

  return (
    <div className="flex flex-col gap-3 h-full overflow-auto p-3.5">
      {/* Header bar with backend selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border)]">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-center justify-center">
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-hover)]" />
          </div>
          <div>
            <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">AI-Assisted {kind} Generator</div>
            <div className="text-[10.5px] text-[var(--text-muted)]">
              Use Codex, Antigravity, OpenCode CLI, or BYO API key · Validate → Preview → Diff → Apply
            </div>
          </div>
        </div>
        <BackendPicker stage={stage} value={choice} onChange={setChoice} />
      </div>

      {/* Instructions */}
      <div className="flex flex-col gap-2">
        <Textarea
          label="What should AI create or change?"
          rows={3}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder={`Describe how to create or modify "${name}" in MotionStudio ${expectedKind}() code…`}
        />
        {ideas.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {ideas.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => setInstructions(idea)}
                className="text-[10.5px] px-2 py-1 rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                + {idea}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" onClick={runGenerate} disabled={busy}>
          {busy ? <Spinner className="w-3.5 h-3.5 text-white" /> : <Wand2 className="w-3.5 h-3.5" />}
          {busy ? "Generating…" : currentCode.trim() ? "Generate revision" : "Generate code"}
        </Button>
        <Button
          variant="subtle"
          size="sm"
          onClick={() => {
            copyText(
              instructions.trim()
                ? `${promptText}\n\n## User instructions\n${instructions.trim()}`
                : promptText,
            );
            emitToast("Full prompt copied to clipboard", "success");
          }}
        >
          <Copy className="w-3.5 h-3.5" /> Copy prompt
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setShowManual((v) => !v)}>
          {showManual ? "Hide paste box" : "Paste AI reply"}
        </Button>
      </div>

      {showManual && (
        <div className="flex flex-col gap-2 p-3 rounded-lg bg-[var(--bg-panel)] border border-[var(--border)]">
          <Textarea
            label="Paste code reply from any external AI chat/tool"
            rows={5}
            value={manualPaste}
            onChange={(e) => setManualPaste(e.target.value)}
            placeholder="```python&#10;def draw(canvas, t, progress, scene, api): ...&#10;```"
            className="font-mono-code"
          />
          <div className="flex justify-end gap-2">
            <Button size="xs" onClick={handleValidateManual} variant="accent">
              <Play className="w-3 h-3" /> Load for Preview & Diff
            </Button>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg bg-[var(--rose-soft)] border border-[var(--rose)]/40 px-3 py-2 text-[11.5px] text-rose-200">
          <AlertCircle className="w-4 h-4 text-[var(--rose)] shrink-0 mt-0.5" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {/* Candidate result review: preview + diff + apply */}
      {candidateCode && (
        <div className="flex flex-col gap-3 rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-panel)] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-semibold text-[var(--text-primary)]">Proposed Code Ready</span>
              {meta && <span className="text-[10.5px] text-[var(--text-muted)] font-mono-code">{meta}</span>}
            </div>
            <div className="flex items-center gap-1.5">
              <Button variant="ghost" size="xs" onClick={() => setShowPreview((p) => !p)}>
                <Eye className="w-3 h-3" /> {showPreview ? "Hide preview" : "Preview"}
              </Button>
              <Button variant="ghost" size="xs" onClick={() => setCandidateCode("")}>
                <RotateCcw className="w-3 h-3" /> Discard
              </Button>
              {onApplyAsNewVersion && (
                <Button
                  variant="accent"
                  size="xs"
                  onClick={() => {
                    onApplyAsNewVersion(candidateCode, instructions.slice(0, 40) || "AI revision");
                    setCandidateCode("");
                  }}
                >
                  Save as new version
                </Button>
              )}
              <Button
                variant="primary"
                size="xs"
                onClick={() => {
                  onApplyCode(candidateCode);
                  setCandidateCode("");
                  emitToast("Applied AI code to editor", "success");
                }}
              >
                <Check className="w-3 h-3" /> Apply code
              </Button>
            </div>
          </div>

          {showPreview && (
            <div className="h-56">
              <ElementStage kind={kind} code={candidateCode} name={`${name} (AI preview)`} duration={6} />
            </div>
          )}

          <DiffView before={currentCode} after={candidateCode} />

          {rawReply && rawReply !== candidateCode && (
            <details className="text-[11px] text-[var(--text-muted)]">
              <summary className="cursor-pointer hover:text-[var(--text-primary)]">View raw AI response</summary>
              <pre className="mt-1.5 p-2 rounded bg-[var(--bg-input)] border border-[var(--border)] overflow-auto max-h-40 font-mono-code text-[10.5px] whitespace-pre-wrap">
                {rawReply}
              </pre>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
