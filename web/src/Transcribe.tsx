import { useEffect, useMemo, useState } from "react";
import {
  AudioLines,
  Captions,
  LoaderCircle,
  Plus,
  Trash2,
  WandSparkles,
} from "lucide-react";
import { useStudio } from "./studio";
import { api, B, Modal, Num, Select, notice } from "./ui";
import type { Asset } from "./model";
import { reviseCue, type CaptionCue } from "./captions";

type Adapter = {
  id: string;
  name: string;
  available: boolean;
  modelPresent: boolean;
  dependencies: boolean;
  languages: string[];
  license: string;
};
type Status = { ffmpeg: boolean; adapters: Adapter[]; offlineOnly: boolean };

async function transcribeRequest<T>(body: unknown): Promise<T> {
  try {
    const response = await fetch("/api/transcribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(900_000),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok)
      throw Error(
        typeof result?.detail === "string"
          ? result.detail
          : `Request failed (${response.status})`,
      );
    return result as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError")
      throw Error(
        "Local transcription took too long. Try a shorter media file or another adapter.",
      );
    throw err;
  }
}

export default function Transcribe() {
  const { p, edit, open, assets } = useStudio();
  const media = useMemo(
    () =>
      assets.filter((a) => ["audio", "video"].includes(a.kind) && !a.missing),
    [assets],
  );
  const [src, setSrc] = useState("");
  const [adapter, setAdapter] = useState("kalam");
  const [language, setLanguage] = useState("hi");
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState<Status | null>(null);
  const [cues, setCues] = useState<CaptionCue[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Status>("transcribe/status")
      .then((v) => {
        setStatus(v);
        const best = v.adapters.find((a) => a.available);
        if (best) setAdapter(best.id);
      })
      .catch((e) => setError(String(e)));
  }, []);
  useEffect(() => {
    if (!src && media.length) setSrc(media[0].src);
  }, [media, src]);
  const selectedAsset = media.find((a) => a.src === src);
  const selectedAdapter = status?.adapters.find((a) => a.id === adapter);

  async function run() {
    setBusy(true);
    setError("");
    try {
      const result = await transcribeRequest<{ cues: CaptionCue[] }>({
        src,
        adapter,
        language,
        offset,
      });
      setCues(result.cues);
      if (!result.cues.length)
        setError("No speech was detected. Try another language or media file.");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  function updateCue(index: number, patch: Partial<CaptionCue>) {
    setCues((old) =>
      old.map((cue, n) => (n === index ? reviseCue(cue, patch) : cue)),
    );
  }
  function updateWord(
    ci: number,
    wi: number,
    patch: Partial<CaptionCue["words"][number]>,
  ) {
    updateCue(ci, {
      words: cues[ci].words.map((word, m) =>
        m === wi ? { ...word, ...patch, source: "edited" } : word,
      ),
    });
  }
  async function apply() {
    if (!cues.length) return;
    const captionCues = [
      ...(p.captionCues || []).filter(
        (c) =>
          c.audioRef !== cues[0].audioRef ||
          !c.words.some((w) => w.source === "generated"),
      ),
      ...cues,
    ];
    try {
      await api("validate", { ...p, captionCues, captions: true });
    } catch {
      setError(
        "Check the text and timing of each word. End times must follow start times.",
      );
      return;
    }
    edit({ captionCues, captions: true });
    notice(
      `Added ${cues.length} editable caption cue${cues.length === 1 ? "" : "s"}`,
    );
    open("");
  }

  return (
    <Modal wide title="Transcribe local media" close={() => open("")}>
      <div className="stack">
        <p className="muted">
          Transcription runs on this computer. Only registered MotionStudio
          audio and video assets can be selected; no media is sent to an online
          service.
        </p>
        {!media.length ? (
          <div className="libraryEmpty">
            <AudioLines />
            <strong>No registered audio or video</strong>
            <span>
              Import media in the Library, then return here to create timed
              captions.
            </span>
          </div>
        ) : (
          <>
            <div className="pair">
              <Select
                label="Local media"
                value={src}
                options={media.map(
                  (a) => [a.src, `${a.name} · ${a.kind}`] as [string, string],
                )}
                set={setSrc}
              />
              <Select
                label="ASR adapter"
                value={adapter}
                options={(status?.adapters || []).map(
                  (a) =>
                    [
                      a.id,
                      a.name + (a.available ? " · ready" : " · unavailable"),
                    ] as [string, string],
                )}
                set={setAdapter}
              />
            </div>
            {selectedAsset &&
              (selectedAsset.kind === "audio" ? (
                <audio controls src={selectedAsset.src} />
              ) : (
                <video
                  controls
                  preload="metadata"
                  src={selectedAsset.src}
                  style={{
                    width: "100%",
                    maxHeight: 220,
                    background: "var(--soft)",
                    borderRadius: 8,
                  }}
                />
              ))}
            <div className="pair">
              <Select
                label="Language"
                value={language}
                options={[
                  ["hi", "Hindi (hi)"],
                  ["en", "English (en)"],
                ]}
                set={setLanguage}
              />
              <Num
                label="Timeline offset"
                value={offset}
                min={0}
                max={86400}
                step={0.1}
                unit="sec"
                set={setOffset}
              />
            </div>
            {selectedAdapter && (
              <div
                className="stack"
                style={{
                  border: "1px solid var(--line)",
                  borderRadius: 9,
                  padding: 10,
                }}
              >
                <div className="row">
                  <strong>{selectedAdapter.name}</strong>
                  <span className="grow" />
                  <span className="badge">
                    {selectedAdapter.available
                      ? "Ready"
                      : selectedAdapter.modelPresent
                        ? "Dependency missing"
                        : "Model missing"}
                  </span>
                </div>
                <small className="muted">{selectedAdapter.license}</small>
              </div>
            )}
            {status && !status.ffmpeg && (
              <p className="error">
                FFmpeg is unavailable. MotionStudio needs its configured local
                FFmpeg to prepare audio.
              </p>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="row end">
              <B
                className="primary"
                disabled={
                  !selectedAdapter?.available || !status?.ffmpeg || !src || busy
                }
                onClick={run}
              >
                {busy ? <LoaderCircle /> : <WandSparkles />}{" "}
                {busy ? "Transcribing locally…" : "Transcribe"}
              </B>
            </div>
            {!!cues.length && (
              <section
                className="stack"
                style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}
              >
                <div className="row">
                  <h3 className="grow">Review caption cues</h3>
                  <span className="badge">
                    {cues.length} cues · edit before applying
                  </span>
                </div>
                {cues.map((cue, ci) => (
                  <article key={cue.id} className="libraryDetail stack">
                    <div className="row">
                      <strong className="grow">Cue {ci + 1}</strong>
                      <B
                        tip="Remove cue"
                        onClick={() =>
                          setCues((old) => old.filter((_, n) => n !== ci))
                        }
                      >
                        <Trash2 />
                      </B>
                    </div>
                    <div className="pair">
                      <Num
                        label="Start"
                        value={cue.start}
                        min={0}
                        step={0.01}
                        set={(v) => updateCue(ci, { start: v })}
                      />
                      <Num
                        label="End"
                        value={cue.end}
                        min={0.01}
                        step={0.01}
                        set={(v) => updateCue(ci, { end: v })}
                      />
                    </div>
                    <label className="field">
                      <span className="label">Caption text</span>
                      <textarea
                        rows={2}
                        value={cue.text}
                        onChange={(e) =>
                          updateCue(ci, { text: e.target.value })
                        }
                      />
                    </label>
                    <details>
                      <summary>Word timings · {cue.words.length}</summary>
                      {cue.words.map((word, wi) => (
                        <div
                          className="pair"
                          key={`${cue.id}-${wi}`}
                          style={{
                            gridTemplateColumns:
                              "minmax(68px,1fr) minmax(68px,1fr) minmax(110px,2fr) auto",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <input
                            aria-label={`Word ${wi + 1} start`}
                            type="number"
                            min="0"
                            step=".01"
                            value={word.start}
                            onChange={(e) =>
                              updateWord(ci, wi, {
                                start: Number(e.target.value),
                              })
                            }
                          />
                          <input
                            aria-label={`Word ${wi + 1} end`}
                            type="number"
                            min="0"
                            step=".01"
                            value={word.end}
                            onChange={(e) =>
                              updateWord(ci, wi, {
                                end: Number(e.target.value),
                              })
                            }
                          />
                          <input
                            aria-label={`Word ${wi + 1} text`}
                            value={word.text}
                            onChange={(e) =>
                              updateWord(ci, wi, { text: e.target.value })
                            }
                          />
                          {word.confidence != null && (
                            <small className="muted">
                              {Math.round(word.confidence * 100)}%
                            </small>
                          )}
                        </div>
                      ))}
                      {!cue.words.length && (
                        <small className="muted">
                          This adapter returned cue timing without word-level
                          spans.
                        </small>
                      )}
                    </details>
                  </article>
                ))}
                <div className="row end">
                  <B
                    className="primary"
                    disabled={!cues.length}
                    onClick={apply}
                  >
                    <Captions /> Apply {cues.length} cues
                  </B>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
