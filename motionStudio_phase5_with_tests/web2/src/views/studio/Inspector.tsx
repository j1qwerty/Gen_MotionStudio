import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CodeXml,
  Copy,
  Eye,
  EyeOff,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { Layer, Scene } from "../../types";
import { useStudio } from "../../store/studioStore";
import { api } from "../../lib/api";
import { copyText, emitToast, uid } from "../../lib/utils";
import { CodeEditor } from "../../components/CodeEditor";
import { AiAssistPanel } from "../../components/AiAssistPanel";
import { Badge, Button, Input, SelectField, Textarea } from "../../components/ui";

type InspectorTab = "props" | "code" | "ai";

export function Inspector() {
  const {
    project,
    scene,
    sceneIndex,
    layer,
    selectedLayerId,
    selectLayer,
    patchScene,
    patchLayer,
    removeLayer,
    mutateProject,
  } = useStudio();

  const [tab, setTab] = useState<InspectorTab>("props");
  const [promptCache, setPromptCache] = useState("");

  const loadPrompt = async () => {
    try {
      const res = await api.promptScene(project, scene.id, "");
      setPromptCache(res.prompt);
      return res.prompt;
    } catch {
      return "";
    }
  };

  const moveLayerOrder = (id: string, delta: -1 | 1) => {
    mutateProject((d) => ({
      ...d,
      scenes: d.scenes.map((s) => {
        if (s.id !== scene.id) return s;
        const idx = s.layers.findIndex((x) => x.id === id);
        const target = idx + delta;
        if (idx < 0 || target < 0 || target >= s.layers.length) return s;
        const next = [...s.layers];
        const [item] = next.splice(idx, 1);
        next.splice(target, 0, item);
        return { ...s, layers: next };
      }),
    }));
  };

  const duplicateLayer = (l: Layer) => {
    const copy = { ...l, id: uid(), name: `${l.name} copy`, x: Math.min(92, l.x + 4), y: Math.min(92, l.y + 4) };
    patchScene({ layers: [...scene.layers, copy] });
    selectLayer(copy.id);
  };

  const toggleSecondaryStyle = (styleId: string) => {
    const current = scene.styles || [];
    const next = current.includes(styleId) ? current.filter((x) => x !== styleId) : [...current, styleId];
    patchScene({ styles: next });
  };

  const motionOptions: [string, string][] = [
    ["", "— None —"],
    ...project.presets.filter((p) => p.kind === "motion").map((p): [string, string] => [p.id, p.name]),
  ];
  const effectOptions: [string, string][] = [
    ["", "— None —"],
    ...project.presets.filter((p) => p.kind === "effect").map((p): [string, string] => [p.id, p.name]),
  ];
  const styleOptions: [string, string][] = [
    ["", "— None —"],
    ...project.styles.map((s): [string, string] => [s.id, s.name]),
  ];

  const editingTargetLabel = layer ? `Layer · ${layer.name}` : `Scene ${sceneIndex + 1} · ${scene.name}`;
  const activeCode = layer ? layer.code || "" : scene.code || "";

  return (
    <aside className="flex flex-col w-68 xl:w-76 shrink-0 border-l border-[var(--border)] bg-[var(--bg-surface)] min-h-0 overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2.5 border-b border-[var(--border)] bg-[var(--bg-panel)] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {layer ? "Layer Inspector" : "Scene Inspector"}
          </div>
          <div className="text-[12.5px] font-semibold text-[var(--text-primary)] truncate">{editingTargetLabel}</div>
        </div>
        {layer && (
          <Button variant="ghost" size="xs" onClick={() => selectLayer("")}>
            Scene
          </Button>
        )}
      </div>

      {/* Sub-tabs */}
      <div className="grid grid-cols-3 border-b border-[var(--border)] bg-[var(--bg-panel)] p-1 gap-1 shrink-0">
        {(
          [
            ["props", "Properties", SlidersHorizontal],
            ["code", "Code", CodeXml],
            ["ai", "AI Edit", Sparkles],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id);
              if (id === "ai") loadPrompt();
            }}
            className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
              tab === id
                ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto min-h-0">
        {tab === "props" && (
          <div className="p-3 flex flex-col gap-3.5">
            {layer ? (
              <>
                <Input
                  label="Layer name"
                  value={layer.name}
                  onChange={(e) => patchLayer({ name: e.target.value })}
                />
                {layer.type === "text" && (
                  <Textarea
                    label="Text content"
                    rows={2}
                    value={layer.text}
                    onChange={(e) => patchLayer({ text: e.target.value })}
                  />
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    label="X (%)"
                    type="number"
                    value={layer.x}
                    onChange={(e) => patchLayer({ x: Number(e.target.value) })}
                  />
                  <Input
                    label="Y (%)"
                    type="number"
                    value={layer.y}
                    onChange={(e) => patchLayer({ y: Number(e.target.value) })}
                  />
                  <Input
                    label="Size (%)"
                    type="number"
                    value={layer.size}
                    onChange={(e) => patchLayer({ size: Number(e.target.value) })}
                  />
                  <Input
                    label="Rotation (°)"
                    type="number"
                    value={layer.rotation}
                    onChange={(e) => patchLayer({ rotation: Number(e.target.value) })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">Color</span>
                    <div className="flex items-center gap-1.5 h-8 rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-1.5">
                      <input
                        type="color"
                        value={layer.color || "#ffffff"}
                        onChange={(e) => patchLayer({ color: e.target.value })}
                        className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                      />
                      <input
                        value={layer.color}
                        onChange={(e) => patchLayer({ color: e.target.value })}
                        className="flex-1 min-w-0 bg-transparent text-[11px] font-mono-code text-[var(--text-primary)] focus:outline-none"
                      />
                    </div>
                  </label>
                  <Input
                    label="Opacity (0–1)"
                    type="number"
                    min={0}
                    max={1}
                    step={0.05}
                    value={layer.opacity}
                    onChange={(e) => patchLayer({ opacity: Math.max(0, Math.min(1, Number(e.target.value))) })}
                  />
                </div>
                {layer.type === "text" && (
                  <SelectField
                    label="Font family"
                    value={layer.font}
                    options={[
                      ["Georgia", "Georgia"],
                      ["Arial", "Arial"],
                      ["Impact", "Impact"],
                    ]}
                    onChange={(v) => patchLayer({ font: v })}
                  />
                )}
                <SelectField
                  label="Animation preset"
                  value={layer.motion}
                  options={motionOptions}
                  onChange={(v) => patchLayer({ motion: v })}
                />
                <SelectField
                  label="Effect preset"
                  value={layer.effect}
                  options={effectOptions}
                  onChange={(v) => patchLayer({ effect: v })}
                />
                <div className="flex items-center gap-1.5 pt-2 border-t border-[var(--border)]">
                  <Button variant="subtle" size="xs" onClick={() => patchLayer({ hidden: !layer.hidden })}>
                    {layer.hidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    {layer.hidden ? "Show" : "Hide"}
                  </Button>
                  <Button variant="subtle" size="xs" onClick={() => duplicateLayer(layer)}>
                    <Copy className="w-3 h-3" /> Duplicate
                  </Button>
                  <Button variant="danger" size="xs" className="ml-auto" onClick={() => removeLayer(layer.id)}>
                    <Trash2 className="w-3 h-3" /> Delete
                  </Button>
                </div>
              </>
            ) : (
              <>
                <Input
                  label="Scene name"
                  value={scene.name}
                  onChange={(e) => patchScene({ name: e.target.value })}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    label="Duration (s)"
                    type="number"
                    min={0.5}
                    max={600}
                    step={0.5}
                    value={scene.duration}
                    onChange={(e) => patchScene({ duration: Math.max(0.5, Number(e.target.value)) })}
                  />
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">Background</span>
                    <div className="flex items-center gap-1.5 h-8 rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-1.5">
                      <input
                        type="color"
                        value={scene.background?.startsWith("#") ? scene.background : "#11101d"}
                        onChange={(e) => patchScene({ background: e.target.value })}
                        className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                      />
                      <input
                        value={scene.background}
                        onChange={(e) => patchScene({ background: e.target.value })}
                        className="flex-1 min-w-0 bg-transparent text-[11px] font-mono-code text-[var(--text-primary)] focus:outline-none"
                      />
                    </div>
                  </label>
                </div>

                <SelectField
                  label="Primary art style"
                  value={scene.style}
                  options={styleOptions}
                  onChange={(v) => patchScene({ style: v })}
                />

                {project.styles.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Secondary styles (mix)
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {project.styles.map((st) => {
                        const active = (scene.styles || []).includes(st.id);
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => toggleSecondaryStyle(st.id)}
                            className={`px-2 py-0.5 rounded text-[10.5px] cursor-pointer border transition-colors ${
                              active
                                ? "bg-[var(--cyan-soft)] border-[var(--cyan)]/50 text-[var(--cyan)]"
                                : "bg-[var(--bg-elevated)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {st.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <SelectField<Scene["camera"]>
                    label="Camera"
                    value={scene.camera}
                    options={[
                      ["Still", "Still"],
                      ["Push in", "Push in"],
                      ["Pull out", "Pull out"],
                      ["Pan left", "Pan left"],
                      ["Pan right", "Pan right"],
                    ]}
                    onChange={(v) => patchScene({ camera: v })}
                  />
                  <SelectField<Scene["transition"]>
                    label="Transition"
                    value={scene.transition}
                    options={[
                      ["Cut", "Cut"],
                      ["Fade", "Fade"],
                      ["Wipe", "Wipe"],
                    ]}
                    onChange={(v) => patchScene({ transition: v })}
                  />
                </div>

                <Textarea
                  label="Caption text"
                  rows={2}
                  value={scene.caption}
                  onChange={(e) => patchScene({ caption: e.target.value })}
                />
                <Textarea
                  label="Narration / voice script"
                  rows={2}
                  value={scene.voice}
                  onChange={(e) => patchScene({ voice: e.target.value })}
                />
                <Textarea
                  label="Scene prompt notes"
                  rows={2}
                  value={scene.prompt}
                  onChange={(e) => patchScene({ prompt: e.target.value })}
                />

                {/* Layers stack */}
                <div className="pt-2 border-t border-[var(--border)] flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      Layers ({scene.layers.length})
                    </span>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={async () => {
                        const pr = await loadPrompt();
                        if (pr) {
                          copyText(pr);
                          emitToast("Scene prompt copied", "success");
                        }
                      }}
                    >
                      <Copy className="w-3 h-3" /> Copy prompt
                    </Button>
                  </div>
                  {scene.layers.map((l, idx) => (
                    <div
                      key={l.id}
                      onClick={() => selectLayer(l.id)}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md border cursor-pointer text-[11.5px] transition-colors ${
                        selectedLayerId === l.id
                          ? "bg-[var(--accent-soft)] border-[var(--accent)]/50 text-[var(--text-primary)]"
                          : "bg-[var(--bg-panel)] border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                      }`}
                    >
                      <span className="flex-1 truncate">{l.name}</span>
                      {l.code && <Badge tone="emerald">code</Badge>}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayerOrder(l.id, -1);
                        }}
                        disabled={idx === 0}
                        className="p-0.5 hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayerOrder(l.id, 1);
                        }}
                        disabled={idx === scene.layers.length - 1}
                        className="p-0.5 hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          patchLayer({ hidden: !l.hidden }, l.id);
                        }}
                        className="p-0.5 hover:text-white cursor-pointer"
                      >
                        {l.hidden ? <EyeOff className="w-3 h-3 text-[var(--amber)]" /> : <Eye className="w-3 h-3" />}
                      </button>
                    </div>
                  ))}
                  {scene.layers.length === 0 && (
                    <div className="text-[11px] text-[var(--text-muted)] text-center py-3">
                      Insert elements from the left drawer or write scene code.
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {tab === "code" && (
          <div className="flex flex-col h-full p-2 gap-2">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] px-1">
              <span>{layer ? "Layer draw() code" : "Scene draw() code"}</span>
              {activeCode && (
                <button
                  type="button"
                  onClick={() => {
                    copyText(activeCode);
                    emitToast("Code copied", "success");
                  }}
                  className="text-[var(--accent-hover)] hover:underline cursor-pointer"
                >
                  Copy
                </button>
              )}
            </div>
            <div className="flex-1 min-h-[260px]">
              <CodeEditor
                value={activeCode}
                expectedKind="draw"
                onChange={(val) => {
                  if (layer) patchLayer({ code: val });
                  else patchScene({ code: val });
                }}
              />
            </div>
          </div>
        )}

        {tab === "ai" && (
          <AiAssistPanel
            kind={layer ? (layer.type === "character" ? "character" : "snippet") : "scene"}
            name={layer ? layer.name : scene.name}
            promptText={promptCache || `MotionStudio ${layer ? "layer" : "scene"}: ${editingTargetLabel}\nExisting code:\n${activeCode}`}
            currentCode={activeCode}
            onApplyCode={(code) => {
              if (layer) patchLayer({ code });
              else patchScene({ code });
            }}
          />
        )}
      </div>
    </aside>
  );
}
