import { useState } from "react";
import { Image as ImageIcon, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import { api } from "../../lib/api";
import { emitToast, hexToContrast, pickFile } from "../../lib/utils";
import { Button, Input, Spinner } from "../../components/ui";

export function buildPaletteCode(colors: string[]): string {
  const list = colors.length ? colors : ["#0f172a", "#38bdf8", "#818cf8", "#f472b6", "#f8fafc"];
  return `import math

COLORS = ${JSON.stringify(list)}

def draw(canvas, t, progress, scene, api):
    api.clear(COLORS[0])
    n = len(COLORS)
    w = 1280 / max(1, n)
    for i in range(n):
        bob = math.sin(t * 2.0 + i * 0.7) * 14
        api.box(i * w + 14, 120 + bob, w - 28, 420, COLORS[i], 20)
        api.text(COLORS[i], i * w + w / 2, 608, 24, "#f8fafc", True, "center")
`;
}

export function PaletteEditor({
  colors,
  onChange,
  onSyncCode,
}: {
  colors: string[];
  onChange: (next: string[]) => void;
  onSyncCode: (code: string) => void;
}) {
  const [mood, setMood] = useState("");
  const [busy, setBusy] = useState(false);

  const safeColors = colors.length ? colors : ["#0f172a", "#38bdf8", "#818cf8", "#f472b6", "#f8fafc"];

  const generateMood = async () => {
    if (!mood.trim()) {
      emitToast("Enter a mood description first (e.g. 'cyberpunk rain neon').", "error");
      return;
    }
    setBusy(true);
    try {
      const res = await api.generatePalette("mood", mood.trim(), undefined, Math.floor(Math.random() * 99999));
      onChange(res.colors);
      onSyncCode(buildPaletteCode(res.colors));
      emitToast(`Generated ${res.harmony} palette`, "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const generateFromImage = async () => {
    const file = await pickFile("image/*");
    if (!file) return;
    setBusy(true);
    try {
      const res = await api.paletteFromImage(file);
      onChange(res.colors);
      onSyncCode(buildPaletteCode(res.colors));
      emitToast(`Extracted ${res.colors.length} colors from image`, "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const updateColor = (idx: number, hex: string) => {
    const next = [...safeColors];
    next[idx] = hex;
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-3 shrink-0">
      {/* Interactive Swatch Bar */}
      <div className="flex h-24 min-h-[88px] shrink-0 rounded-lg overflow-hidden border border-[var(--border-strong)]">
        {safeColors.map((c, idx) => (
          <div
            key={idx}
            className="flex-1 min-w-0 flex flex-col items-center justify-end p-2 relative group"
            style={{ backgroundColor: c }}
          >
            <input
              type="color"
              value={c.startsWith("#") && c.length === 7 ? c : "#8b5cf6"}
              onChange={(e) => updateColor(idx, e.target.value)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              title="Click to pick color"
            />
            <span
              className="text-[10px] leading-tight font-mono-code font-semibold px-1.5 py-0.5 rounded pointer-events-none truncate max-w-full"
              style={{ color: hexToContrast(c) }}
            >
              {c}
            </span>
          </div>
        ))}
      </div>

      {/* Swatch list editor */}
      <div className="flex flex-wrap gap-1.5">
        {safeColors.map((c, idx) => (
          <div
            key={idx}
            className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-1.5 py-1"
          >
            <input
              type="color"
              value={c.startsWith("#") && c.length === 7 ? c : "#8b5cf6"}
              onChange={(e) => updateColor(idx, e.target.value)}
              className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
            />
            <input
              value={c}
              onChange={(e) => updateColor(idx, e.target.value)}
              className="w-16 bg-transparent text-[11px] font-mono-code text-[var(--text-primary)] focus:outline-none"
            />
            {safeColors.length > 2 && (
              <button
                type="button"
                onClick={() => onChange(safeColors.filter((_, i) => i !== idx))}
                className="text-[var(--text-muted)] hover:text-[var(--rose)] cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
        <Button
          variant="subtle"
          size="xs"
          onClick={() => onChange([...safeColors, "#6366f1"])}
        >
          <Plus className="w-3 h-3" /> Add color
        </Button>
        <Button
          variant="accent"
          size="xs"
          onClick={() => {
            onSyncCode(buildPaletteCode(safeColors));
            emitToast("Synced palette swatches to Python code", "success");
          }}
        >
          <Sparkles className="w-3 h-3" /> Sync to Code
        </Button>
      </div>

      {/* Palette Generators */}
      <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-3 flex flex-col gap-2">
        <div className="text-[11px] font-semibold text-[var(--text-secondary)]">Palette Generator</div>
        <div className="flex gap-2">
          <div className="flex-1">
            <Input
              placeholder="Describe mood (e.g. warm editorial paper, cyberpunk neon, forest dusk)…"
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && generateMood()}
            />
          </div>
          <Button variant="primary" size="sm" onClick={generateMood} disabled={busy}>
            {busy ? <Spinner className="w-3.5 h-3.5 text-white" /> : <Wand2 className="w-3.5 h-3.5" />}
            Generate
          </Button>
          <Button variant="subtle" size="sm" onClick={generateFromImage} disabled={busy}>
            <ImageIcon className="w-3.5 h-3.5" /> From Image
          </Button>
        </div>
      </div>
    </div>
  );
}
