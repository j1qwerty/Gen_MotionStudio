import { useMemo, useState } from "react";
import {
  Circle,
  CodeXml,
  Film,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Music,
  Palette,
  Plus,
  Search,
  Sparkles,
  Square,
  Type,
  Upload,
  Users,
  Wand2,
  Zap,
  ExternalLink,
} from "lucide-react";
import type { ElementKind } from "../../types";
import { useStudio } from "../../store/studioStore";
import { api } from "../../lib/api";
import { emitToast, newCue, newLayer, pickFile, startOf } from "../../lib/utils";
import { Badge, Button } from "../../components/ui";

type DrawerSection = "scenes" | "elements" | "layers" | "media";

const KIND_FILTERS: { id: "all" | ElementKind; label: string }[] = [
  { id: "all", label: "All" },
  { id: "character", label: "Chars" },
  { id: "style", label: "Styles" },
  { id: "palette", label: "Palettes" },
  { id: "scene", label: "Scenes" },
  { id: "animation", label: "Anim" },
  { id: "effect", label: "FX" },
  { id: "sound", label: "Sound" },
  { id: "snippet", label: "Code" },
];

export function InsertDrawer() {
  const {
    project,
    sceneIndex,
    scene,
    elements,
    assets,
    refreshAssets,
    addLayer,
    addScene,
    seek,
    insertElementIntoProject,
    jumpToElement,
    mutateProject,
  } = useStudio();

  const [section, setSection] = useState<DrawerSection>("elements");
  const [kindFilter, setKindFilter] = useState<"all" | ElementKind>("all");
  const [q, setQ] = useState("");

  const filteredElements = useMemo(() => {
    const query = q.trim().toLowerCase();
    return elements.filter((el) => {
      if (kindFilter !== "all" && el.kind !== kindFilter) return false;
      if (!query) return true;
      return (
        el.name.toLowerCase().includes(query) ||
        el.description.toLowerCase().includes(query) ||
        el.tags.some((t) => t.toLowerCase().includes(query))
      );
    });
  }, [elements, kindFilter, q]);

  const filteredAssets = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return assets;
    return assets.filter((a) => a.name.toLowerCase().includes(query));
  }, [assets, q]);

  const handleUpload = async () => {
    const file = await pickFile("image/*,video/*,audio/*");
    if (!file) return;
    try {
      const uploaded = await api.uploadAsset(file);
      await refreshAssets();
      emitToast(`Uploaded "${uploaded.name}"`, "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <aside className="flex flex-col w-60 xl:w-64 shrink-0 border-r border-[var(--border)] bg-[var(--bg-surface)] min-h-0 overflow-hidden">
      {/* Drawer tabs */}
      <div className="grid grid-cols-4 border-b border-[var(--border)] bg-[var(--bg-panel)] p-1 gap-0.5 shrink-0">
        {(
          [
            ["elements", "Library", Sparkles],
            ["scenes", "Scenes", Film],
            ["layers", "Insert", Layers],
            ["media", "Media", ImageIcon],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`flex flex-col items-center justify-center py-1.5 rounded-md text-[10px] font-medium cursor-pointer transition-colors ${
              section === id
                ? "bg-[var(--accent-soft)] text-[#c4b5fd]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <Icon className="w-3.5 h-3.5 mb-0.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Search bar (elements & media) */}
      {(section === "elements" || section === "media") && (
        <div className="p-2 border-b border-[var(--border)] shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={section === "elements" ? "Search code elements…" : "Search media…"}
              className="w-full h-7.5 rounded-md border border-[var(--border)] bg-[var(--bg-input)] pl-8 pr-2 text-[11.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-focus)]"
            />
          </div>
          {section === "elements" && (
            <div className="flex flex-wrap gap-1 mt-2">
              {KIND_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setKindFilter(f.id)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                    kindFilter === f.id
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-auto p-2 flex flex-col gap-1.5 min-h-0">
        {section === "elements" && (
          <>
            {filteredElements.slice(0, 80).map((el) => {
              const colors: string[] = Array.isArray(el.data?.colors) ? el.data.colors : [];
              return (
                <div
                  key={el.id}
                  className="group rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] p-2 transition-colors flex flex-col gap-1.5"
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[var(--text-primary)] truncate">{el.name}</div>
                      <div className="flex items-center gap-1 mt-0.5">
                        <Badge tone={el.origin === "builtin" ? "cyan" : "accent"}>{el.kind}</Badge>
                        {el.code && <Badge tone="emerald">code</Badge>}
                        <span className="text-[10px] text-[var(--text-muted)]">v{el.version}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Open in full element tab"
                        onClick={() => jumpToElement(el.kind, el.id)}
                        className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </button>
                      <Button
                        variant="accent"
                        size="xs"
                        onClick={() =>
                          insertElementIntoProject(el, { asNewScene: el.kind === "scene" })
                        }
                      >
                        <Plus className="w-3 h-3" /> Insert
                      </Button>
                    </div>
                  </div>
                  {colors.length > 0 && (
                    <div className="flex h-2.5 rounded overflow-hidden border border-black/20">
                      {colors.slice(0, 6).map((c, i) => (
                        <div key={`${c}-${i}`} className="flex-1" style={{ backgroundColor: c }} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {filteredElements.length === 0 && (
              <div className="text-center py-8 text-[11.5px] text-[var(--text-muted)]">
                No matching elements found.
              </div>
            )}
          </>
        )}

        {section === "scenes" && (
          <>
            <Button variant="primary" size="sm" onClick={() => addScene()} className="w-full mb-1">
              <Plus className="w-3.5 h-3.5" /> Add Scene
            </Button>
            {project.scenes.map((sc, idx) => {
              const active = idx === sceneIndex;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => seek(startOf(project, idx))}
                  className={`w-full text-left rounded-lg border p-2 cursor-pointer transition-colors flex items-center gap-2.5 ${
                    active
                      ? "bg-[var(--accent-soft)] border-[var(--accent)]/55"
                      : "bg-[var(--bg-panel)] border-[var(--border)] hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  <div
                    className="w-14 h-9 rounded border border-white/10 shrink-0 flex items-center justify-center text-[10px] font-bold text-white/80"
                    style={{
                      background: sc.background?.startsWith("#")
                        ? sc.background
                        : sc.background
                          ? `center/cover url("${sc.background}")`
                          : "#151426",
                    }}
                  >
                    {idx + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium text-[var(--text-primary)] truncate">{sc.name}</div>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-[var(--text-muted)]">
                      <span>{sc.duration}s</span>
                      <span>·</span>
                      <span>{sc.layers.length}L</span>
                      {sc.code && <Badge tone="emerald">code</Badge>}
                    </div>
                  </div>
                </button>
              );
            })}
          </>
        )}

        {section === "layers" && (
          <div className="flex flex-col gap-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] px-1">
              Quick Add to "{scene.name}"
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Button variant="subtle" size="sm" onClick={() => addLayer(newLayer("text", "", "Title text"))}>
                <Type className="w-3.5 h-3.5 text-[var(--cyan)]" /> Text
              </Button>
              <Button
                variant="subtle"
                size="sm"
                onClick={() =>
                  addLayer({
                    ...newLayer("character", "", "Code Graphic"),
                    code: `import math\n\ndef draw(canvas, t, progress, scene, api):\n    api.box(340, 210, 600, 300, "#8b5cf6", 28, "#22d3ee")\n    api.text("CODE LAYER", 640, 375, 48, "#ffffff", True, "center")\n`,
                    size: 55,
                  })
                }
              >
                <CodeXml className="w-3.5 h-3.5 text-[var(--accent)]" /> Code Layer
              </Button>
              <Button variant="subtle" size="sm" onClick={() => addLayer(newLayer("circle", "", "Circle"))}>
                <Circle className="w-3.5 h-3.5 text-pink-400" /> Circle
              </Button>
              <Button variant="subtle" size="sm" onClick={() => addLayer(newLayer("box", "", "Box"))}>
                <Square className="w-3.5 h-3.5 text-amber-400" /> Box
              </Button>
            </div>

            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] px-1 mt-2">
              Open Dedicated Element Studios
            </div>
            <div className="flex flex-col gap-1">
              {(
                [
                  ["character", "Browse & Create Characters", Users],
                  ["style", "Browse Styles & Code BGs", Palette],
                  ["animation", "Animations Library", Wand2],
                  ["effect", "Effects Library", Zap],
                  ["sound", "Sounds & Procedural Music", Music],
                  ["dialogue", "Scene Dialogue & Voices", MessageSquare],
                ] as const
              ).map(([k, label, Icon]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => jumpToElement(k)}
                  className="flex items-center gap-2 px-2.5 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-panel)] hover:bg-[var(--bg-elevated)] text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                >
                  <Icon className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {section === "media" && (
          <>
            <Button variant="primary" size="sm" onClick={handleUpload} className="w-full mb-1">
              <Upload className="w-3.5 h-3.5" /> Upload Image / Video / Audio
            </Button>
            <div className="grid grid-cols-2 gap-1.5">
              {filteredAssets.map((asset) => (
                <div
                  key={asset.src}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] overflow-hidden flex flex-col"
                >
                  <div className="h-16 bg-black/40 flex items-center justify-center overflow-hidden">
                    {asset.kind === "image" ? (
                      <img src={asset.src} alt={asset.name} className="w-full h-full object-cover" />
                    ) : asset.kind === "video" ? (
                      <Film className="w-5 h-5 text-[var(--cyan)]" />
                    ) : (
                      <Music className="w-5 h-5 text-[var(--accent)]" />
                    )}
                  </div>
                  <div className="p-1.5 flex items-center justify-between gap-1">
                    <span className="text-[10px] truncate text-[var(--text-secondary)]">{asset.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (asset.kind === "audio") {
                          const cue = { ...newCue(asset.name, "music"), src: asset.src, scene: scene.id };
                          mutateProject((d) => ({ ...d, audio: [...d.audio, cue] }));
                          emitToast(`Added audio "${asset.name}" to timeline`, "success");
                        } else {
                          addLayer(newLayer(asset.kind, asset.src, asset.name));
                          emitToast(`Inserted "${asset.name}"`, "success");
                        }
                      }}
                      className="text-[10px] font-semibold text-[var(--accent-hover)] hover:underline cursor-pointer shrink-0"
                    >
                      +Use
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {filteredAssets.length === 0 && (
              <div className="text-center py-8 text-[11.5px] text-[var(--text-muted)]">
                No uploaded media yet.
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
