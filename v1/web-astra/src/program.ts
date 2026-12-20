import { useEffect, useState } from "react";
import type { Project, Scene, Cue } from "./model";
import { api } from "./ui";
export function scripted(p: Project, s: Scene) {
  return !!(
    p.code ||
    s.code ||
    p.styles.find((a) => a.id === s.style)?.code ||
    (s.styles || []).some((id) => p.styles.find((a) => a.id === id)?.code) ||
    s.layers.some(
      (l) =>
        l.code ||
        p.presets.some(
          (a) => a.code && (a.id === l.motion || a.id === l.effect),
        ),
    )
  );
}
type Frame = Record<string, any>;
const cache = new Map<string, Promise<Frame[]>>();
export function frames(p: Project, s: Scene, chunk: number, still?: number) {
  // Only send the active scene, used programs and preceding timing information.
  const index = p.scenes.findIndex((a) => a.id === s.id);
  const wantedStyles = new Set([s.style, ...(s.styles || [])]);
  const project = {
    ...p,
    audio: [],
    templates: [],
    characters: [],
    presets: p.presets.filter((a) =>
      s.layers.some((l) => [l.motion, l.effect].includes(a.id)),
    ),
    styles: p.styles.filter((a) => wantedStyles.has(a.id)),
    scenes: p.scenes.map((a) =>
      a.id === s.id
        ? s
        : {
            ...a,
            code: "",
            style: "",
            styles: [],
            layers: [],
            prompt: "",
            caption: "",
            voice: "",
            dialogue: [],
          },
    ),
  };
  if (index < 0) project.scenes = [s];
  const key = JSON.stringify([project, chunk, still]);
  let promise = cache.get(key);
  if (!promise) {
    const times =
      still !== undefined
        ? [still]
        : Array.from(
            {
              length: Math.min(
                48,
                Math.max(1, Math.ceil((s.duration - chunk * 3) * 16)),
              ),
            },
            (_, i) => chunk * 3 + i / 16,
          );
    promise = api<Frame[]>("frames", { project, scene: s.id, times }).catch(
      (e) => {
        cache.delete(key);
        throw e;
      },
    );
    cache.set(key, promise);
    if (cache.size > 32) cache.delete(cache.keys().next().value!);
  }
  return promise;
}
export function useFrame(
  p: Project,
  s: Scene,
  t: number,
  playing: boolean,
  thumbnail = false,
) {
  const active = scripted(p, s);
  const chunk = Math.max(
    0,
    Math.floor(Math.min(t, Math.max(0, s.duration - 0.001)) / 3),
  );
  const [state, set] = useState<{
    id: string;
    chunk: number;
    rows?: Frame[];
    error?: string;
  }>();
  useEffect(() => {
    let current = true;
    let loaded = false;
    const publish = (rows: Frame[]) => {
      if (current) set({ id: s.id, chunk, rows });
    };
    const timer = setTimeout(
      () => {
        if (!active) return;
        const fail = (e: Error) => {
          if (current) set({ id: s.id, chunk, error: e.message });
        };
        if (thumbnail || !playing)
          frames(p, s, chunk, t)
            .then((rows) => {
              if (!loaded) publish(rows);
            })
            .catch((e) => {
              if (thumbnail) fail(e);
            });
        if (!thumbnail)
          frames(p, s, chunk)
            .then((rows) => {
              loaded = true;
              publish(rows);
            })
            .catch(fail);
      },
      thumbnail ? 120 : 30,
    );
    return () => {
      clearTimeout(timer);
      current = false;
    };
  }, [p, s, chunk, active]);
  useEffect(() => {
    if (!playing) return;
    const next = p.scenes[p.scenes.findIndex((a) => a.id === s.id) + 1];
    if (active && (chunk + 1) * 3 < s.duration)
      frames(p, s, chunk + 1).catch(() => {});
    else if (next && scripted(p, next)) frames(p, next, 0).catch(() => {});
  }, [active, p, s, chunk, playing]);
  if (!active) return { row: {} as Frame };
  if (state?.id !== s.id || state.chunk !== chunk)
    return { row: {} as Frame, loading: true };
  const rows = state.rows;
  return {
    row:
      rows?.[
        Math.max(0, Math.min(rows.length - 1, Math.floor((t - chunk * 3) * 16)))
      ] ?? ({} as Frame),
    error: state.error,
  };
}
const scores = new Map<string, Promise<Blob>>();
export function score(c: Cue) {
  const key = JSON.stringify(c);
  if (!scores.has(key)) {
    if (scores.size > 8) scores.delete(scores.keys().next().value!);
    scores.set(
      key,
      fetch("/api/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: key,
      })
        .then(async (r) => {
          if (!r.ok) throw Error((await r.json()).detail);
          return r.blob();
        })
        .catch((e) => {
          scores.delete(key);
          throw e;
        }),
    );
  }
  return scores.get(key)!;
}
export function useSound(c: Cue) {
  const [src, set] = useState("");
  useEffect(() => {
    if (!c.code) return;
    let active = true,
      url = "";
    score(c)
      .then((blob) => {
        if (active) {
          url = URL.createObjectURL(blob);
          set(url);
        }
      })
      .catch(() => set(""));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [c]);
  return c.code ? src : c.src;
}

// --- Library element preview (Phase 1/2) ---------------------------------

const elementCache = new Map<
  string,
  Promise<{ rows: Frame[]; times: number[] }>
>();
export function elementPreview(
  code: string,
  kind: string,
  duration = 6,
  times = [0, 1, 2, 3, 4, 5],
) {
  const key = JSON.stringify([code, kind, duration, times]);
  let promise = elementCache.get(key);
  if (!promise) {
    promise = api<{ rows: Frame[]; times: number[] }>("elements/preview", {
      code,
      kind,
      duration,
      times,
    }).catch((e) => {
      elementCache.delete(key);
      throw e;
    });
    elementCache.set(key, promise);
    if (elementCache.size > 32)
      elementCache.delete(elementCache.keys().next().value!);
  }
  return promise;
}

// Sound element preview: reuse the score endpoint with a synthetic cue.
const soundCache = new Map<string, Promise<Blob>>();
export function soundPreview(code: string, duration = 12) {
  const key = JSON.stringify([code, duration]);
  let promise = soundCache.get(key);
  if (!promise) {
    const cue: Cue = {
      code,
      kind: "music",
      src: "",
      scene: "",
      id: "element",
      name: "Sound preview",
      start: 0,
      trim: 0,
      duration,
      volume: 1,
      fade: 0,
      loop: false,
      muted: false,
      prompt: {},
    };
    promise = score(cue);
    soundCache.set(key, promise);
    if (soundCache.size > 8) soundCache.delete(soundCache.keys().next().value!);
  }
  return promise;
}
