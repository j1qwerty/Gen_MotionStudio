import { useEffect, useState } from "react";
import type { Cue, FrameRow, Project, Scene } from "../types";
import { api } from "./api";

export function isSceneScripted(p: Project, s: Scene): boolean {
  return Boolean(
    p.code ||
      s.code ||
      p.styles.find((a) => a.id === s.style)?.code ||
      (s.styles || []).some((id) => p.styles.find((a) => a.id === id)?.code) ||
      s.layers.some(
        (l) => l.code || p.presets.some((a) => a.code && (a.id === l.motion || a.id === l.effect)),
      ),
  );
}

const frameCache = new Map<string, Promise<FrameRow[]>>();

export function fetchSceneFrames(p: Project, s: Scene, chunk: number, sampleRate = 12): Promise<FrameRow[]> {
  const index = p.scenes.findIndex((a) => a.id === s.id);
  const wantedStyles = new Set([s.style, ...(s.styles || [])]);
  const slim: Project = {
    ...p,
    audio: [],
    templates: [],
    characters: [],
    presets: p.presets.filter((a) => s.layers.some((l) => l.motion === a.id || l.effect === a.id)),
    styles: p.styles.filter((a) => wantedStyles.has(a.id)),
    scenes: p.scenes.map((a) =>
      a.id === s.id
        ? s
        : { ...a, code: "", style: "", styles: [], layers: [], prompt: "", caption: "", voice: "", dialogue: [] },
    ),
  };
  if (index < 0) slim.scenes = [s];

  const chunkDur = 3;
  const key = JSON.stringify([slim, chunk, sampleRate]);
  let promise = frameCache.get(key);
  if (!promise) {
    const count = Math.min(48, Math.max(1, Math.ceil((s.duration - chunk * chunkDur) * sampleRate)));
    const times = Array.from({ length: count }, (_, idx) => Number((chunk * chunkDur + idx / sampleRate).toFixed(3)));
    promise = api.frames(slim, s.id, times).catch((e) => {
      frameCache.delete(key);
      throw e;
    });
    frameCache.set(key, promise);
    if (frameCache.size > 40) frameCache.delete(frameCache.keys().next().value!);
  }
  return promise;
}

export function useSceneFrame(
  p: Project,
  s: Scene,
  t: number,
  playing: boolean,
  quality: "fast" | "accurate" = "accurate",
) {
  const sampleRate = quality === "fast" ? 8 : 16;
  const active = isSceneScripted(p, s);
  const chunk = Math.max(0, Math.floor(Math.min(t, Math.max(0, s.duration - 0.001)) / 3));
  const [state, setState] = useState<{
    id: string;
    chunk: number;
    rate: number;
    rows?: FrameRow[];
    error?: string;
  }>();

  useEffect(() => {
    let alive = true;
    if (!active) return;
    fetchSceneFrames(p, s, chunk, sampleRate)
      .then((rows) => {
        if (alive) setState({ id: s.id, chunk, rate: sampleRate, rows });
      })
      .catch((e) => {
        if (alive) setState({ id: s.id, chunk, rate: sampleRate, error: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      alive = false;
    };
  }, [p, s, chunk, active, sampleRate]);

  useEffect(() => {
    if (!playing || !active) return;
    const next = p.scenes[p.scenes.findIndex((a) => a.id === s.id) + 1];
    if ((chunk + 1) * 3 < s.duration) {
      fetchSceneFrames(p, s, chunk + 1, sampleRate).catch(() => {});
    } else if (next && isSceneScripted(p, next)) {
      fetchSceneFrames(p, next, 0, sampleRate).catch(() => {});
    }
  }, [active, p, s, chunk, playing, sampleRate]);

  if (!active) return { row: {} as FrameRow, loading: false, error: "" };
  if (state?.id !== s.id || state.chunk !== chunk || state.rate !== sampleRate) {
    return { row: {} as FrameRow, loading: true, error: "" };
  }
  const rows = state.rows ?? [];
  const idx = Math.max(0, Math.min(rows.length - 1, Math.floor((t - chunk * 3) * sampleRate)));
  return { row: rows[idx] ?? ({} as FrameRow), loading: false, error: state.error ?? "" };
}

const elPreviewCache = new Map<string, Promise<{ rows: FrameRow[]; times: number[] }>>();

export function fetchElementPreview(
  code: string,
  kind: string,
  duration = 6,
  times: number[] = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5],
) {
  const key = JSON.stringify([code, kind, duration, times]);
  let promise = elPreviewCache.get(key);
  if (!promise) {
    promise = api.elementPreview(code, kind, duration, times).catch((e) => {
      elPreviewCache.delete(key);
      throw e;
    });
    elPreviewCache.set(key, promise);
    if (elPreviewCache.size > 64) elPreviewCache.delete(elPreviewCache.keys().next().value!);
  }
  return promise;
}

const scoreCache = new Map<string, Promise<Blob>>();

export function fetchScoreBlob(cue: Cue): Promise<Blob> {
  const key = JSON.stringify([cue.code, cue.duration, cue.name, cue.kind]);
  let promise = scoreCache.get(key);
  if (!promise) {
    promise = api.scoreBlob(cue).catch((e) => {
      scoreCache.delete(key);
      throw e;
    });
    scoreCache.set(key, promise);
    if (scoreCache.size > 16) scoreCache.delete(scoreCache.keys().next().value!);
  }
  return promise;
}

export function useCueAudioUrl(cue: Cue): { url: string; loading: boolean; error: string } {
  const [url, setUrl] = useState(cue.code ? "" : cue.src);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!cue.code) {
      setUrl(cue.src);
      setError("");
      setLoading(false);
      return;
    }
    let alive = true;
    let objUrl = "";
    setLoading(true);
    setError("");
    fetchScoreBlob(cue)
      .then((blob) => {
        if (!alive) return;
        objUrl = URL.createObjectURL(blob);
        setUrl(objUrl);
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [cue.code, cue.duration, cue.src]);

  return { url, loading, error };
}

export function clearPreviewCaches() {
  frameCache.clear();
  elPreviewCache.clear();
  scoreCache.clear();
}
