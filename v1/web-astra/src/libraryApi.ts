import { useEffect, useState } from "react";
import { api } from "./ui";
import type { LibraryElement, ElementVersion, ElementKind } from "./model";
import { elementPreview } from "./program";

export const KINDS: [ElementKind, string][] = [
  ["style", "Art styles"],
  ["palette", "Color palettes"],
  ["character", "Characters"],
  ["animation", "Animations"],
  ["effect", "Effects"],
  ["scene", "Scenes"],
  ["sound", "Sounds"],
  ["dialogue", "Dialogue"],
  ["snippet", "Code snippets"],
];

export const CODE_KIND: Record<string, string> = {
  animation: "motion",
  sound: "audio",
};

export const KIND_LABEL: Record<string, string> = Object.fromEntries(
  KINDS.map(([k, label]) => [k, label.replace(/s$/, "")]),
);

export async function listElements(kind?: string) {
  const q = kind ? `elements?kind=${encodeURIComponent(kind)}` : "elements";
  return api<LibraryElement[]>(q);
}

export async function getElement(id: string) {
  return api<{ element: LibraryElement; versions: ElementVersion[] }>(
    `elements/${id}`,
  );
}

export async function createElement(
  e: Partial<LibraryElement> & { kind: ElementKind; name: string },
) {
  return api<LibraryElement>("elements", e);
}

export async function updateElement(
  id: string,
  patch: Record<string, unknown>,
) {
  return api<LibraryElement>(`elements/${id}`, patch, "PUT");
}

export async function deleteElement(id: string) {
  return api<{ deleted: string }>(`elements/${id}`, undefined, "DELETE");
}

export async function elementVersions(id: string) {
  return api<ElementVersion[]>(`elements/${id}/versions`);
}

export async function saveVersion(id: string, name: string) {
  return api<ElementVersion>(`elements/${id}/versions`, { name });
}

export async function restoreVersion(id: string, vid: string) {
  return api<LibraryElement>(`elements/${id}/versions/${vid}/restore`, {});
}

export async function referenceFor(kind: string) {
  return api<{ kind: string; prompt: string; code: string; source?: string }>(
    `elements/reference/${kind}`,
  );
}

export async function promptForElement(r: {
  kind: string;
  action?: string;
  instructions?: string;
  elementId?: string;
  data?: Record<string, unknown>;
  code?: string;
  context?: Record<string, unknown>;
}) {
  return api<{ prompt: string }>("prompts/element", r);
}

export async function promptForScene(
  project: unknown,
  scene: string,
  instructions = "",
) {
  return api<{ prompt: string }>("prompts/scene", {
    project,
    scene,
    instructions,
  });
}

export async function promptForMaster(project: unknown, instructions = "") {
  return api<{ prompt: string }>("prompts/master", { project, instructions });
}

export async function promptForDialogue(
  project: unknown,
  scene: string,
  instructions = "",
) {
  return api<{ prompt: string }>("prompts/dialogue", {
    project,
    scene,
    instructions,
  });
}

export async function generatePalette(
  mode: "mood" | "style",
  text = "",
  style?: unknown,
) {
  return api<{ colors: string[]; harmony: string; description: string }>(
    "palettes/generate",
    {
      mode,
      text,
      style: style || {},
    },
  );
}

export async function paletteFromImage(file: File) {
  const form = new FormData();
  form.append("file", file);
  return api<{ colors: string[]; harmony: string; description: string }>(
    "palettes/from-image",
    form,
  );
}

/** Auto-regenerating prompt hook (REQ PROMPT-2): recomputes when deps change. */
export function useAutoPrompt(deps: unknown[], build: () => Promise<string>) {
  const [text, set] = useState("");
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setBusy(true);
    build()
      .then((v) => {
        if (!active) return;
        setChanged((old) => old && v !== "");
        set((prev) => {
          if (prev && prev !== v) setChanged(true);
          return v;
        });
      })
      .catch(() => {})
      .finally(() => active && setBusy(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { text, changed, busy, clearChanged: () => setChanged(false) };
}

/** Live element preview hook: draw-code rows at a scrubbed time. */
export function useElementRows(
  code: string,
  kind: string,
  duration = 6,
  times = [0, 1, 2, 3, 4, 5],
) {
  const [rows, setRows] = useState<Record<string, any>[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setRows(null);
    setError("");
    if (!code.trim()) return;
    elementPreview(code, CODE_KIND[kind] || kind, duration, times)
      .then((r) => active && setRows(r.rows))
      .catch((e) => active && setError(String(e?.message || e)));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, kind, duration, JSON.stringify(times)]);
  return { rows, error };
}
