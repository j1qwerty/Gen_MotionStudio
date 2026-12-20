import type { ElementKind } from "../../types";
import { Input, SelectField, Textarea, Checkbox } from "../../components/ui";
import { PaletteEditor } from "./PaletteEditor";
import { DialogueEditor } from "./DialogueEditor";

export function StructuredFields({
  kind,
  name,
  description,
  tagsText,
  data,
  onMetaChange,
  onDataChange,
  onSyncCode,
}: {
  kind: ElementKind;
  name: string;
  description: string;
  tagsText: string;
  data: Record<string, any>;
  onMetaChange: (patch: { name?: string; description?: string; tagsText?: string }) => void;
  onDataChange: (patch: Record<string, any>) => void;
  onSyncCode: (code: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3 p-3.5 overflow-auto h-full">
      <div className="grid grid-cols-2 gap-2.5">
        <Input
          label="Name"
          value={name}
          onChange={(e) => onMetaChange({ name: e.target.value })}
        />
        <Input
          label="Tags (comma-separated)"
          value={tagsText}
          placeholder="cinematic, cute, neon, intro…"
          onChange={(e) => onMetaChange({ tagsText: e.target.value })}
        />
      </div>

      <Textarea
        label="Description"
        rows={2}
        value={description}
        onChange={(e) => onMetaChange({ description: e.target.value })}
        placeholder="Describe this element's look, behavior, or intended usage…"
      />

      {/* Kind-specific structured fields */}
      {kind === "palette" && (
        <PaletteEditor
          colors={Array.isArray(data.colors) ? data.colors : []}
          onChange={(colors) => onDataChange({ colors })}
          onSyncCode={onSyncCode}
        />
      )}

      {kind === "style" && (
        <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--border)]">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">Base background</span>
              <div className="flex items-center gap-1.5 h-8 rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2">
                <input
                  type="color"
                  value={
                    typeof data.background === "string" && data.background.startsWith("#")
                      ? data.background
                      : "#11101d"
                  }
                  onChange={(e) => onDataChange({ background: e.target.value })}
                  className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
                <input
                  value={data.background || "#11101d"}
                  onChange={(e) => onDataChange({ background: e.target.value })}
                  className="flex-1 bg-transparent text-[11px] font-mono-code focus:outline-none"
                />
              </div>
            </label>
            <SelectField
              label="Typography"
              value={(data.font as "Georgia" | "Arial" | "Impact") || "Georgia"}
              options={[
                ["Georgia", "Georgia"],
                ["Arial", "Arial"],
                ["Impact", "Impact"],
              ]}
              onChange={(font) => onDataChange({ font })}
            />
          </div>
          <Textarea
            label="Style guidance (do / don't rules)"
            rows={2}
            value={data.guidance || ""}
            onChange={(e) => onDataChange({ guidance: e.target.value })}
          />
          <PaletteEditor
            colors={Array.isArray(data.colors) ? data.colors : ["#11101d", "#8b5cf6", "#22d3ee"]}
            onChange={(colors) => onDataChange({ colors })}
            onSyncCode={onSyncCode}
          />
        </div>
      )}

      {(kind === "animation" || kind === "effect") && (
        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--border)]">
          <Input
            label="Action / Type"
            value={data.action || (kind === "animation" ? "Drift" : "Glow")}
            onChange={(e) => onDataChange({ action: e.target.value })}
          />
          <SelectField
            label="Easing"
            value={(data.easing as "linear" | "ease-out" | "ease-in-out") || "ease-out"}
            options={[
              ["linear", "Linear"],
              ["ease-out", "Ease out"],
              ["ease-in-out", "Ease in-out"],
            ]}
            onChange={(easing) => onDataChange({ easing })}
          />
          <Input
            label="Duration (s)"
            type="number"
            step={0.1}
            min={0.1}
            value={data.duration ?? 2}
            onChange={(e) => onDataChange({ duration: Number(e.target.value) })}
          />
          <Input
            label="Delay (s)"
            type="number"
            step={0.1}
            min={0}
            value={data.delay ?? 0}
            onChange={(e) => onDataChange({ delay: Number(e.target.value) })}
          />
          <Input
            label="Intensity"
            type="number"
            step={0.1}
            min={0.1}
            max={5}
            value={data.intensity ?? 1}
            onChange={(e) => onDataChange({ intensity: Number(e.target.value) })}
          />
          <div className="flex items-end pb-1.5">
            <Checkbox
              label="Loop animation"
              checked={Boolean(data.loop ?? true)}
              onChange={(loop) => onDataChange({ loop })}
            />
          </div>
        </div>
      )}

      {kind === "sound" && (
        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--border)]">
          <SelectField
            label="Sound kind"
            value={(data.kind as "music" | "voice" | "sound") || "music"}
            options={[
              ["music", "Background music"],
              ["sound", "Sound effect (SFX)"],
              ["voice", "Voice"],
            ]}
            onChange={(v) => onDataChange({ kind: v })}
          />
          <Input
            label="Duration (s)"
            type="number"
            min={1}
            max={60}
            value={data.duration ?? 8}
            onChange={(e) => onDataChange({ duration: Number(e.target.value) })}
          />
        </div>
      )}

      {kind === "character" && (
        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--border)]">
          <Input
            label="Category (male / female / fictional / creature)"
            value={data.category || ""}
            onChange={(e) => onDataChange({ category: e.target.value })}
          />
          <Input
            label="Default stage size (%)"
            type="number"
            min={5}
            max={100}
            value={data.size ?? 45}
            onChange={(e) => onDataChange({ size: Number(e.target.value) })}
          />
          <div className="col-span-2">
            <Input
              label="Image source (optional /art/ or /media/)"
              value={data.src || ""}
              placeholder="Leave blank for pure code-drawn character"
              onChange={(e) => onDataChange({ src: e.target.value })}
            />
          </div>
        </div>
      )}

      {kind === "scene" && (
        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--border)]">
          <Input
            label="Default duration (s)"
            type="number"
            min={0.5}
            value={data.duration ?? 5}
            onChange={(e) => onDataChange({ duration: Number(e.target.value) })}
          />
          <Input
            label="Background color"
            value={data.background || "#11101d"}
            onChange={(e) => onDataChange({ background: e.target.value })}
          />
        </div>
      )}

      {kind === "dialogue" && (
        <div className="pt-2 border-t border-[var(--border)]">
          <DialogueEditor />
        </div>
      )}
    </div>
  );
}
