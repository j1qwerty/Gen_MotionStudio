import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CodeXml,
  Copy,
  ExternalLink,
  FileCode2,
  GitBranch,
  History,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { ElementKind, ElementVersion, LibraryElement } from "../types";
import { useStudio } from "../store/studioStore";
import { api } from "../lib/api";
import {
  codeKindForElement,
  copyText,
  ELEMENT_META,
  emitToast,
  formatStamp,
} from "../lib/utils";
import { STARTER_CODE } from "../lib/templates";
import { ElementStage } from "../components/ElementStage";
import { CodeEditor } from "../components/CodeEditor";
import { AiAssistPanel } from "../components/AiAssistPanel";
import { DiffView } from "../components/DiffView";
import { Badge, Button, EmptyState, Input, Spinner, Textarea } from "../components/ui";
import { ElementCard } from "./elements/ElementCard";
import { StructuredFields } from "./elements/StructuredFields";
import { DialogueEditor } from "./elements/DialogueEditor";

type WorkbenchTab = "code" | "prompt" | "ai" | "props" | "json" | "versions";

export function ElementStudioView({ kind }: { kind: ElementKind }) {
  const {
    elements,
    selectedElementId,
    setSelectedElementId,
    upsertElementLocal,
    removeElementLocal,
    insertElementIntoProject,
    confirmAction,
    scene,
  } = useStudio();

  const meta = ELEMENT_META[kind];
  const expectedKind = codeKindForElement(kind);

  const [originFilter, setOriginFilter] = useState<"all" | "builtin" | "user">("all");
  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState("");

  // Working draft state
  const [workbenchTab, setWorkbenchTab] = useState<WorkbenchTab>(kind === "dialogue" ? "props" : "code");
  const [draftName, setDraftName] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftTagsText, setDraftTagsText] = useState("");
  const [draftCode, setDraftCode] = useState("");
  const [draftPrompt, setDraftPrompt] = useState("");
  const [draftData, setDraftData] = useState<Record<string, any>>({});
  const [draftJson, setDraftJson] = useState("{}");
  const [promptDirty, setPromptDirty] = useState(false);
  const [promptEditedManually, setPromptEditedManually] = useState(false);
  const [promptBusy, setPromptBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [runVersion, setRunVersion] = useState(0);
  const [versionLabel, setVersionLabel] = useState("");
  const [versions, setVersions] = useState<ElementVersion[]>([]);
  const [previewVersion, setPreviewVersion] = useState<ElementVersion | null>(null);
  const [dirty, setDirty] = useState(false);

  const itemsOfKind = useMemo(() => elements.filter((e) => e.kind === kind), [elements, kind]);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    itemsOfKind.forEach((e) => e.tags.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([t]) => t);
  }, [itemsOfKind]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return itemsOfKind.filter((el) => {
      if (originFilter !== "all" && el.origin !== originFilter) return false;
      if (tagFilter && !el.tags.includes(tagFilter)) return false;
      if (!q) return true;
      return (
        el.name.toLowerCase().includes(q) ||
        el.description.toLowerCase().includes(q) ||
        el.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [itemsOfKind, originFilter, tagFilter, search]);

  const selectedId = selectedElementId[kind] || filtered[0]?.id || itemsOfKind[0]?.id || "";
  const selected = useMemo(
    () => itemsOfKind.find((e) => e.id === selectedId) ?? null,
    [itemsOfKind, selectedId],
  );

  // Load selected element into draft
  useEffect(() => {
    if (!selected) return;
    setDraftName(selected.name);
    setDraftDesc(selected.description || "");
    setDraftTagsText((selected.tags || []).join(", "));
    setDraftCode(selected.code || "");
    setDraftPrompt(selected.prompt || "");
    setDraftData(selected.data || {});
    setDraftJson(JSON.stringify(selected.data || {}, null, 2));
    setDirty(false);
    setPromptDirty(false);
    setPromptEditedManually(false);
    setPreviewVersion(null);
    api
      .elementVersions(selected.id)
      .then(setVersions)
      .catch(() => setVersions([]));
  }, [selected?.id, selected?.version]);

  // Reset filter when switching kind tab
  useEffect(() => {
    setOriginFilter("all");
    setSearch("");
    setTagFilter("");
    setWorkbenchTab(kind === "dialogue" ? "props" : "code");
  }, [kind]);

  const parseTags = () =>
    draftTagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 12);

  const regeneratePrompt = async (silent = false) => {
    setPromptBusy(true);
    try {
      const res = await api.promptElement({
        kind,
        action: selected ? "revise" : "create",
        instructions: draftDesc || `Create a high quality ${meta.singular.toLowerCase()} named "${draftName}"`,
        data: { ...draftData, name: draftName, tags: parseTags() },
        code: draftCode,
        context: { activeScene: scene.name, tags: parseTags() },
      });
      setDraftPrompt(res.prompt);
      setPromptEditedManually(false);
      setPromptDirty(false);
      if (!silent) emitToast("Prompt regenerated from current selections", "success");
    } catch (e) {
      if (!silent) emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setPromptBusy(false);
    }
  };

  // Mark prompt out of date when selections change
  const markDirty = (changedSelections = false) => {
    setDirty(true);
    if (changedSelections && !promptEditedManually) {
      setPromptDirty(true);
    }
  };

  const handleCreateNew = async () => {
    setSaving(true);
    try {
      const starter = STARTER_CODE[kind] || "";
      const name = `New ${meta.singular}`;
      const created = await api.createElement({
        kind,
        name,
        description: `Custom code-authored ${meta.singular.toLowerCase()}.`,
        tags: ["custom"],
        code: starter,
        prompt: "",
        data: kind === "palette" ? { colors: ["#0f172a", "#38bdf8", "#818cf8", "#f472b6", "#f8fafc"] } : {},
        origin: "user",
        source: "web2-studio",
      });
      upsertElementLocal(created);
      setSelectedElementId(kind, created.id);
      emitToast(`Created "${created.name}"`, "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const dup = await api.createElement({
        kind,
        name: `${draftName} copy`,
        description: draftDesc,
        tags: parseTags(),
        code: draftCode,
        prompt: draftPrompt,
        data: draftData,
        origin: "user",
        source: `copy:${selected.id}`,
      });
      upsertElementLocal(dup);
      setSelectedElementId(kind, dup.id);
      emitToast(`Duplicated as "${dup.name}"`, "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (overrideCode?: string, customVersionLabel?: string) => {
    if (!selected) {
      await handleCreateNew();
      return;
    }
    setSaving(true);
    try {
      const codeToSave = overrideCode ?? draftCode;
      const updated = await api.updateElement(selected.id, {
        name: draftName.trim() || selected.name,
        description: draftDesc,
        tags: parseTags(),
        code: codeToSave,
        prompt: draftPrompt,
        data: draftData,
      });
      if (customVersionLabel) {
        await api.saveElementVersion(selected.id, customVersionLabel);
      }
      upsertElementLocal(updated);
      const nextVersions = await api.elementVersions(selected.id);
      setVersions(nextVersions);
      if (overrideCode !== undefined) setDraftCode(overrideCode);
      setDirty(false);
      setRunVersion((v) => v + 1);
      emitToast(
        customVersionLabel
          ? `Saved "${updated.name}" (v${updated.version}) · ${customVersionLabel}`
          : `Saved "${updated.name}" (v${updated.version})`,
        "success",
      );
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!selected) return;
    confirmAction(
      `Permanently delete "${selected.name}" from the library?`,
      async () => {
        try {
          await api.deleteElement(selected.id);
          removeElementLocal(selected.id);
          setSelectedElementId(kind, "");
          emitToast(`Deleted "${selected.name}"`, "success");
        } catch (e) {
          emitToast(e instanceof Error ? e.message : String(e), "error");
        }
      },
      "Delete",
    );
  };

  const handleCopyReference = async () => {
    try {
      const ref = await api.elementReference(kind);
      await copyText(ref.code || STARTER_CODE[kind]);
      emitToast(`Copied reference code (${ref.source || kind})`, "success");
    } catch {
      await copyText(STARTER_CODE[kind]);
      emitToast("Copied starter reference code", "success");
    }
  };

  const handleRestoreVersion = async (v: ElementVersion) => {
    if (!selected) return;
    try {
      const restored = await api.restoreElementVersion(selected.id, v.id);
      upsertElementLocal(restored);
      setVersions(await api.elementVersions(selected.id));
      emitToast(`Restored version v${v.version}`, "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const handleSaveSnapshot = async () => {
    if (!selected) return;
    const label = versionLabel.trim() || `Snapshot v${selected.version}`;
    try {
      await api.saveElementVersion(selected.id, label);
      setVersions(await api.elementVersions(selected.id));
      setVersionLabel("");
      emitToast(`Saved version "${label}"`, "success");
    } catch (e) {
      emitToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const applyJsonDraft = () => {
    try {
      const parsed = JSON.parse(draftJson);
      setDraftData(parsed);
      markDirty(true);
      emitToast("Applied JSON data to element draft", "success");
    } catch (e) {
      emitToast(`Invalid JSON: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  };

  const previewDuration = Number(draftData.duration) > 0 ? Number(draftData.duration) : kind === "sound" ? 10 : 6;

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-[var(--bg-app)]">
      {/* LEFT: Comprehensive Browser for this Element Kind */}
      <aside className="w-64 xl:w-72 shrink-0 border-r border-[var(--border)] bg-[var(--bg-surface)] flex flex-col min-h-0 overflow-hidden">
        <div className="p-3 border-b border-[var(--border)] bg-[var(--bg-panel)] flex flex-col gap-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">{meta.label}</h2>
              <p className="text-[10.5px] text-[var(--text-muted)]">
                {itemsOfKind.length} items · {itemsOfKind.filter((x) => x.origin === "builtin").length} built-in
              </p>
            </div>
            <Button variant="primary" size="xs" onClick={handleCreateNew} disabled={saving}>
              <Plus className="w-3.5 h-3.5" /> New
            </Button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${meta.label.toLowerCase()}…`}
              className="w-full h-8 rounded-md border border-[var(--border)] bg-[var(--bg-input)] pl-8 pr-2 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-focus)]"
            />
          </div>

          <div className="flex items-center gap-1">
            {(["all", "builtin", "user"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setOriginFilter(f)}
                className={`flex-1 py-1 rounded text-[11px] font-medium capitalize cursor-pointer border transition-colors ${
                  originFilter === f
                    ? "bg-[var(--bg-active)] border-[var(--accent)]/40 text-[var(--text-primary)]"
                    : "bg-transparent border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                {f === "builtin" ? "Built-in" : f}
              </button>
            ))}
          </div>

          {allTags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {tagFilter && (
                <button
                  type="button"
                  onClick={() => setTagFilter("")}
                  className="px-1.5 py-0.5 rounded bg-[var(--rose-soft)] text-[var(--rose)] text-[9.5px] cursor-pointer"
                >
                  × {tagFilter}
                </button>
              )}
              {allTags.slice(0, 7).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTagFilter(tagFilter === tag ? "" : tag)}
                  className={`px-1.5 py-0.5 rounded text-[9.5px] cursor-pointer border transition-colors ${
                    tagFilter === tag
                      ? "bg-[var(--accent)] text-white border-transparent"
                      : "bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-auto p-2 flex flex-col gap-1.5 min-h-0">
          {filtered.map((el) => (
            <ElementCard
              key={el.id}
              element={el}
              selected={selected?.id === el.id}
              onSelect={() => setSelectedElementId(kind, el.id)}
              onInsert={() => insertElementIntoProject(el, { asNewScene: kind === "scene" })}
            />
          ))}
          {filtered.length === 0 && (
            <EmptyState
              icon={<Sparkles className="w-5 h-5" />}
              title={`No ${meta.label.toLowerCase()} match`}
              description="Try clearing filters or create a new code element."
              action={
                <Button variant="primary" size="xs" onClick={handleCreateNew}>
                  <Plus className="w-3 h-3" /> Create {meta.singular}
                </Button>
              }
            />
          )}
        </div>
      </aside>

      {/* RIGHT: Live Preview + Full Workbench (Code / Prompt / AI / Props / JSON / Versions) */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {selected ? (
          <>
            {/* Element Header Toolbar */}
            <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--border)] bg-[var(--bg-surface)] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <input
                  value={draftName}
                  onChange={(e) => {
                    setDraftName(e.target.value);
                    markDirty(true);
                  }}
                  className="bg-transparent text-[15px] font-semibold text-[var(--text-primary)] focus:outline-none focus:bg-[var(--bg-input)] focus:px-2 rounded border border-transparent focus:border-[var(--border-focus)] min-w-[140px] max-w-[300px]"
                />
                <Badge tone={selected.origin === "builtin" ? "cyan" : "accent"}>{selected.origin}</Badge>
                <Badge tone="neutral">v{selected.version}</Badge>
                {dirty && <Badge tone="amber">unsaved</Badge>}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <Button variant="ghost" size="xs" onClick={handleCopyReference} title="Copy reference example code">
                  <BookOpen className="w-3.5 h-3.5" /> Copy ref code
                </Button>
                <a
                  href={`/preview/element/${selected.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent"
                >
                  <ExternalLink className="w-3 h-3" /> Standalone
                </a>
                <Button variant="subtle" size="xs" onClick={handleDuplicate} disabled={saving}>
                  <Copy className="w-3 h-3" /> Duplicate
                </Button>
                <Button
                  variant="accent"
                  size="xs"
                  onClick={() => insertElementIntoProject(selected, { asNewScene: kind === "scene" })}
                >
                  <Plus className="w-3 h-3" /> Insert in Studio
                </Button>
                <Button variant="primary" size="xs" onClick={() => handleSave()} disabled={saving}>
                  {saving ? <Spinner className="w-3 h-3 text-white" /> : <Save className="w-3 h-3" />}
                  Save
                </Button>
                <Button variant="danger" size="xs" onClick={handleDelete} title="Delete element">
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>
            </header>

            {/* Split Workspace: Live Preview (Top/Left) + Workbench (Bottom/Right) */}
            <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
              {/* Live Element Preview */}
              <div className="lg:w-[48%] p-3 flex flex-col min-h-[260px] lg:min-h-0 border-b lg:border-b-0 lg:border-r border-[var(--border)]">
                {kind === "dialogue" ? (
                  <div className="h-full overflow-auto rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-4">
                    <DialogueEditor />
                  </div>
                ) : (
                  <ElementStage
                    kind={kind}
                    code={draftCode}
                    name={draftName}
                    data={draftData}
                    duration={previewDuration}
                    runVersion={runVersion}
                  />
                )}
              </div>

              {/* Workbench Tabs */}
              <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--bg-surface)]">
                <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--bg-panel)] px-2 pt-1.5 gap-1 shrink-0 overflow-x-auto">
                  <div className="flex items-center gap-0.5">
                    {(
                      [
                        ["code", "Code", CodeXml],
                        ["prompt", "Prompt", FileCode2],
                        ["ai", "AI Assist", Sparkles],
                        ["props", "Properties", SlidersHorizontal],
                        ["json", "JSON", GitBranch],
                        ["versions", `Versions (${versions.length})`, History],
                      ] as const
                    ).map(([id, label, Icon]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setWorkbenchTab(id);
                          if (id === "prompt" && !draftPrompt.trim()) regeneratePrompt(true);
                          if (id === "json") setDraftJson(JSON.stringify(draftData, null, 2));
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 text-[11.5px] font-medium border-b-2 cursor-pointer transition-colors whitespace-nowrap ${
                          workbenchTab === id
                            ? "border-[var(--accent)] text-[var(--text-primary)] bg-[var(--bg-surface)] rounded-t-md"
                            : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {label}
                        {id === "prompt" && promptDirty && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--amber)]" title="Prompt changed" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Workbench Content */}
                <div className="flex-1 min-h-0 overflow-hidden">
                  {workbenchTab === "code" && (
                    <div className="flex flex-col h-full p-2.5 gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Button variant="primary" size="xs" onClick={() => setRunVersion((v) => v + 1)}>
                            <Play className="w-3 h-3" /> Preview Code
                          </Button>
                          <Button
                            variant="subtle"
                            size="xs"
                            onClick={() => {
                              setDraftCode(STARTER_CODE[kind]);
                              markDirty(true);
                              setRunVersion((v) => v + 1);
                            }}
                          >
                            <RotateCcw className="w-3 h-3" /> Load starter
                          </Button>
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => {
                              copyText(draftCode);
                              emitToast("Code copied to clipboard", "success");
                            }}
                          >
                            <Copy className="w-3 h-3" /> Copy
                          </Button>
                        </div>
                        <Button
                          variant="accent"
                          size="xs"
                          onClick={() => handleSave(draftCode, `Edit v${selected.version + 1}`)}
                          disabled={saving}
                        >
                          <Save className="w-3 h-3" /> Save as new version
                        </Button>
                      </div>
                      <div className="flex-1 min-h-0">
                        <CodeEditor
                          value={draftCode}
                          expectedKind={expectedKind}
                          onChange={(val) => {
                            setDraftCode(val);
                            markDirty(true);
                          }}
                          onRun={() => setRunVersion((v) => v + 1)}
                        />
                      </div>
                    </div>
                  )}

                  {workbenchTab === "prompt" && (
                    <div className="flex flex-col h-full p-3.5 gap-3 overflow-auto">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-[12.5px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
                            Editable Element Prompt
                            {promptDirty && <Badge tone="amber">out of sync — regenerate</Badge>}
                            {promptEditedManually && <Badge tone="cyan">manual edit</Badge>}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            Includes code contract, selected tags, properties & context — edit freely or copy for any AI tool.
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button variant="subtle" size="xs" onClick={() => regeneratePrompt(false)} disabled={promptBusy}>
                            {promptBusy ? <Spinner className="w-3 h-3" /> : <RefreshCw className="w-3 h-3" />}
                            Regenerate
                          </Button>
                          <Button
                            variant="primary"
                            size="xs"
                            onClick={() => {
                              copyText(draftPrompt);
                              emitToast("Prompt copied to clipboard", "success");
                            }}
                          >
                            <Copy className="w-3 h-3" /> Copy prompt
                          </Button>
                          <Button variant="accent" size="xs" onClick={() => setWorkbenchTab("ai")}>
                            <Sparkles className="w-3 h-3" /> Run in AI
                          </Button>
                        </div>
                      </div>

                      {/* Selection Summary Pills */}
                      <div className="flex flex-wrap gap-1.5 p-2 rounded-lg bg-[var(--bg-panel)] border border-[var(--border)] text-[10.5px]">
                        <span className="text-[var(--text-muted)] font-semibold uppercase tracking-wide mr-1">
                          Included:
                        </span>
                        <Badge tone="accent">Kind: {kind}</Badge>
                        <Badge tone="cyan">Name: {draftName}</Badge>
                        <Badge tone="neutral">Scene: {scene.name}</Badge>
                        {parseTags().map((t) => (
                          <Badge key={t} tone="emerald">#{t}</Badge>
                        ))}
                        {draftCode.trim() && <Badge tone="neutral">{draftCode.split("\n").length} code lines</Badge>}
                      </div>

                      <div className="flex-1 min-h-[240px]">
                        <Textarea
                          className="h-full min-h-[260px] font-mono-code text-[11.5px] leading-relaxed resize-none"
                          value={draftPrompt}
                          onChange={(e) => {
                            setDraftPrompt(e.target.value);
                            setPromptEditedManually(true);
                            setPromptDirty(false);
                            setDirty(true);
                          }}
                          placeholder="Click Regenerate to build the complete prompt with all selected options and the MotionStudio code contract…"
                        />
                      </div>
                    </div>
                  )}

                  {workbenchTab === "ai" && (
                    <AiAssistPanel
                      kind={kind}
                      name={draftName}
                      promptText={draftPrompt || `Create/revise MotionStudio ${kind} "${draftName}".`}
                      currentCode={draftCode}
                      onApplyCode={(code) => {
                        setDraftCode(code);
                        markDirty(true);
                        setRunVersion((v) => v + 1);
                        setWorkbenchTab("code");
                      }}
                      onApplyAsNewVersion={(code, label) => {
                        handleSave(code, label);
                        setWorkbenchTab("code");
                      }}
                    />
                  )}

                  {workbenchTab === "props" && (
                    <StructuredFields
                      kind={kind}
                      name={draftName}
                      description={draftDesc}
                      tagsText={draftTagsText}
                      data={draftData}
                      onMetaChange={(p) => {
                        if (p.name !== undefined) setDraftName(p.name);
                        if (p.description !== undefined) setDraftDesc(p.description);
                        if (p.tagsText !== undefined) setDraftTagsText(p.tagsText);
                        markDirty(true);
                      }}
                      onDataChange={(patch) => {
                        setDraftData((prev) => ({ ...prev, ...patch }));
                        markDirty(true);
                      }}
                      onSyncCode={(code) => {
                        setDraftCode(code);
                        markDirty(true);
                        setRunVersion((v) => v + 1);
                      }}
                    />
                  )}

                  {workbenchTab === "json" && (
                    <div className="flex flex-col h-full p-2.5 gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11.5px] text-[var(--text-secondary)]">
                          Structured `element.data` JSON
                        </span>
                        <div className="flex gap-1.5">
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => {
                              copyText(draftJson);
                              emitToast("JSON copied", "success");
                            }}
                          >
                            <Copy className="w-3 h-3" /> Copy
                          </Button>
                          <Button variant="primary" size="xs" onClick={applyJsonDraft}>
                            Apply JSON
                          </Button>
                        </div>
                      </div>
                      <div className="flex-1 min-h-0">
                        <CodeEditor
                          value={draftJson}
                          language="json"
                          showLint={false}
                          onChange={setDraftJson}
                        />
                      </div>
                    </div>
                  )}

                  {workbenchTab === "versions" && (
                    <div className="flex flex-col h-full p-3.5 gap-3 overflow-auto">
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <Input
                            placeholder={`Snapshot label (e.g. "Before glow tweak")`}
                            value={versionLabel}
                            onChange={(e) => setVersionLabel(e.target.value)}
                          />
                        </div>
                        <Button variant="primary" size="sm" onClick={handleSaveSnapshot}>
                          <Save className="w-3.5 h-3.5" /> Save snapshot
                        </Button>
                      </div>

                      {previewVersion && (
                        <div className="rounded-lg border border-[var(--accent)]/40 bg-[var(--bg-panel)] p-3 flex flex-col gap-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[12px] font-semibold">
                              Comparing v{previewVersion.version} · {previewVersion.name} vs current
                            </span>
                            <div className="flex gap-1.5">
                              <Button variant="ghost" size="xs" onClick={() => setPreviewVersion(null)}>
                                Close
                              </Button>
                              <Button variant="primary" size="xs" onClick={() => handleRestoreVersion(previewVersion)}>
                                <RotateCcw className="w-3 h-3" /> Restore v{previewVersion.version}
                              </Button>
                            </div>
                          </div>
                          <DiffView before={previewVersion.code || ""} after={draftCode} />
                        </div>
                      )}

                      <div className="flex flex-col gap-1.5">
                        {versions.map((v) => (
                          <div
                            key={v.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <Badge tone="neutral">v{v.version}</Badge>
                                <span className="text-[12px] font-medium text-[var(--text-primary)] truncate">
                                  {v.name}
                                </span>
                              </div>
                              <div className="text-[10.5px] text-[var(--text-muted)] mt-0.5">
                                {formatStamp(v.created)}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Button variant="subtle" size="xs" onClick={() => setPreviewVersion(v)}>
                                Diff
                              </Button>
                              <Button variant="accent" size="xs" onClick={() => handleRestoreVersion(v)}>
                                Restore
                              </Button>
                            </div>
                          </div>
                        ))}
                        {versions.length === 0 && (
                          <div className="text-center py-8 text-[12px] text-[var(--text-muted)]">
                            No version snapshots yet. Saving code edits automatically preserves previous versions.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        ) : (
          <EmptyState
            icon={<Sparkles className="w-6 h-6" />}
            title={`Select or create a ${meta.singular.toLowerCase()}`}
            description={meta.description}
            action={
              <Button variant="primary" size="md" onClick={handleCreateNew}>
                <Plus className="w-4 h-4" /> Create New {meta.singular}
              </Button>
            }
          />
        )}
      </main>
    </div>
  );
}
