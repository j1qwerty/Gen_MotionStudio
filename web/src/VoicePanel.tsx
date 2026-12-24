import { useEffect, useState } from "react";
import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  Download,
  Mic2,
  Sparkles,
} from "lucide-react";
import { B, Modal, api, notice } from "./ui";
import { useStudio } from "./studio";
import { startOf, uid, type DialogueLine } from "./model";
import {
  captionPresets,
  captionsToSrt,
  reviseCue,
  type CaptionCue,
  type CaptionStyle,
} from "./captions";

type VoiceInfo = {
  available: boolean;
  voices_for_language?: Record<string, string[]>;
  message?: string;
};
type Generated = {
  asset: any;
  cue: any;
  caption: CaptionCue;
  duration: number;
};

export default function VoicePanel() {
  const { p, s, i, edit, open, refresh } = useStudio();
  const [sceneIndex, setSceneIndex] = useState(i);
  const current =
    p.scenes[Math.max(0, Math.min(sceneIndex, p.scenes.length - 1))] || s;
  const [lineId, setLineId] = useState(current?.dialogue?.[0]?.id || "");
  const [health, setHealth] = useState<VoiceInfo>({
    available: false,
    message: "Checking local Kokoro…",
  });
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [language, setLanguage] = useState("US English");
  const [voice, setVoice] = useState("");
  const [speed, setSpeed] = useState(1);
  const lines: DialogueLine[] = current?.dialogue || [];
  const line = lines.find((d) => d.id === lineId) || lines[0];
  const cues: CaptionCue[] = (p.captionCues || []) as CaptionCue[];
  const voices = health.voices_for_language?.[language] || [];
  const activeStyle: CaptionStyle =
    (p.captionStyles || []).find((x) => x.id === p.captionStyle) ||
    captionPresets.find((x) => x.id === p.captionStyle) ||
    captionPresets[0];
  useEffect(() => {
    let active = true;
    api<VoiceInfo>("voice/health")
      .then((v) => {
        if (active) setHealth(v);
      })
      .catch((e) => {
        if (active) setHealth({ available: false, message: String(e) });
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (current?.dialogue?.length) setLineId(current.dialogue[0].id);
  }, [current?.id]);
  useEffect(() => {
    if (voices.length && !voices.includes(voice)) {
      const preferred =
        line?.voice && voices.includes(line.voice) ? line.voice : voices[0];
      setVoice(preferred);
    }
  }, [language, health, line?.voice]);
  useEffect(() => {
    const map = health.voices_for_language || {};
    const languageForVoice = Object.keys(map).find(
      (name) => line?.voice && map[name].includes(line.voice),
    );
    const nextLanguage =
      line?.language && map[line.language]
        ? line.language
        : languageForVoice || Object.keys(map)[0] || "US English";
    setLanguage(nextLanguage);
    setVoice(
      line?.voice && map[nextLanguage]?.includes(line.voice)
        ? line.voice
        : map[nextLanguage]?.[0] || "",
    );
    setSpeed(line?.speed || 1);
  }, [line?.id, health]);
  function setLine(patch: Partial<DialogueLine>) {
    if (!line || !current) return;
    edit({
      scenes: p.scenes.map((item) =>
        item.id === current.id
          ? {
              ...item,
              dialogue: lines.map((d) =>
                d.id === line.id ? { ...d, ...patch } : d,
              ),
            }
          : item,
      ),
    });
  }
  async function generate() {
    if (!line || !current || !line.text.trim()) return;
    if (!health.available) {
      setError(
        health.message || "Start the local Kokoro service and try again.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/voice/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(600000),
        body: JSON.stringify({
          text: line.text,
          voice: voice || line.voice,
          speed,
          language,
          scene: current.id,
          start: line.start,
          timelineStart: startOf(p, sceneIndex),
          speaker: line.speaker,
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(
          typeof body?.detail === "string"
            ? body.detail
            : `Voice generation failed (${response.status})`,
        );
      const result = body as Generated;
      const caption = result.caption;
      const oldAudio = line.audio;
      const scenes = p.scenes.map((item) =>
        item.id === current.id
          ? {
              ...item,
              dialogue: lines.map((d) =>
                d.id === line.id
                  ? { ...d, voice, speed, language, audio: result.asset.src }
                  : d,
              ),
            }
          : item,
      );
      edit({
        scenes,
        audio: [
          ...p.audio.filter((c) => !oldAudio || c.src !== oldAudio),
          result.cue,
        ],
        captionCues: [
          ...(p.captionCues || []).filter(
            (c) => !oldAudio || c.audioRef !== oldAudio,
          ),
          caption,
        ],
        captions: true,
      });
      void refresh().catch(notice);
      setError("");
      notice("Kokoro audio and caption added to the project.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  function changeCue(id: string, patch: Partial<CaptionCue>) {
    edit(
      {
        captionCues: cues.map((c) => (c.id === id ? reviseCue(c, patch) : c)),
        captions: true,
      },
      "caption-" + id,
    );
  }
  function useStyle(styleId: string) {
    const existing = p.captionStyles || [];
    const style =
      captionPresets.find((x) => x.id === styleId) ||
      existing.find((x) => x.id === styleId);
    edit({
      captionStyle: styleId,
      ...(style && captionPresets.some((x) => x.id === styleId)
        ? {
            captionStyles: [...existing.filter((x) => x.id !== styleId), style],
          }
        : {}),
    });
  }
  function editStyle(patch: Partial<CaptionStyle>) {
    const updated = { ...activeStyle, ...patch };
    edit({
      captionStyle: updated.id,
      captionStyles: [
        ...(p.captionStyles || []).filter((x) => x.id !== updated.id),
        updated,
      ],
    });
  }
  async function startBackend() {
    setStarting(true);
    setError("");
    try {
      const result = await api<any>("voice/start", {});
      if (result.health) setHealth({ available: true, ...result.health });
      else {
        for (let i = 0; i < 20; i++) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          const next = await api<VoiceInfo>("voice/health");
          if (next.available) {
            setHealth(next);
            break;
          }
        }
      }
      const check = await api<VoiceInfo>("voice/health");
      setHealth(check);
      if (!check.available)
        setError(
          check.message ||
            "Kokoro started but is still loading. Try again in a moment.",
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStarting(false);
    }
  }
  function saveStyle() {
    const name = window.prompt("Name this caption style");
    if (!name?.trim()) return;
    const base =
      (p.captionStyles || []).find((x) => x.id === p.captionStyle) ||
      captionPresets.find((x) => x.id === p.captionStyle) ||
      captionPresets[0];
    const style = { ...base, id: "custom-" + uid(), name: name.trim() };
    edit({
      captionStyle: style.id,
      captionStyles: [...(p.captionStyles || []), style],
    });
  }
  function addLine() {
    const next: DialogueLine = {
      id: uid(),
      speaker: "",
      text: "",
      direction: "",
      start: lines.length ? Math.max(...lines.map((d) => d.start)) + 1 : 0,
      voice: voice,
      language,
      speed,
    };
    edit({
      scenes: p.scenes.map((item) =>
        item.id === current.id ? { ...item, dialogue: [...lines, next] } : item,
      ),
    });
    setLineId(next.id);
  }
  function downloadSrt() {
    const url = URL.createObjectURL(
      new Blob([captionsToSrt(cues)], { type: "text/plain;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${p.name || "captions"}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  }
  const styleName = activeStyle.name;
  return (
    <Modal
      title="Voice & captions"
      close={() => {
        if (!busy) open("");
      }}
      wide
    >
      <div className="voicePanel" inert={busy} aria-busy={busy}>
        <div className="voiceBar">
          <div>
            <strong>{current?.name || "No scene"}</strong>
            <small>
              Scene {sceneIndex + 1} of {p.scenes.length}
            </small>
          </div>
          <div className="row">
            <B
              tip="Previous scene"
              disabled={sceneIndex <= 0}
              onClick={() => setSceneIndex(Math.max(0, sceneIndex - 1))}
            >
              <ChevronLeft />
            </B>
            <B
              tip="Next scene"
              disabled={sceneIndex >= p.scenes.length - 1}
              onClick={() =>
                setSceneIndex(Math.min(p.scenes.length - 1, sceneIndex + 1))
              }
            >
              <ChevronRight />
            </B>
          </div>
        </div>
        <div className="voiceColumns">
          <section className="voiceCard">
            <div className="voiceHeading">
              <Mic2 size={18} />
              <div>
                <strong>Dialogue</strong>
                <small>Generate reusable local voice audio with Kokoro</small>
              </div>
            </div>
            {!health.available && (
              <div className="voiceServiceError" role="status">
                <span>{health.message || "Kokoro service unavailable"}</span>
                <button
                  className="btn primary"
                  disabled={starting}
                  onClick={startBackend}
                >
                  {starting
                    ? "Starting local backend…"
                    : "Start installed Kokoro"}
                </button>
              </div>
            )}
            <label>
              Dialogue line
              <select
                value={line?.id || ""}
                onChange={(e) => setLineId(e.target.value)}
              >
                {lines.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.speaker ? d.speaker + " · " : ""}
                    {d.text.slice(0, 72) || "Untitled line"}
                  </option>
                ))}
              </select>
            </label>
            <B onClick={addLine}>Add dialogue line</B>
            {line ? (
              <>
                <label>
                  Text
                  <textarea
                    value={line.text}
                    onChange={(e) => setLine({ text: e.target.value })}
                    rows={4}
                  />
                </label>
                <div className="voiceFormRow">
                  <label>
                    Speaker
                    <input
                      value={line.speaker}
                      onChange={(e) => setLine({ speaker: e.target.value })}
                    />
                  </label>
                  <label>
                    Start · scene seconds
                    <input
                      type="number"
                      min="0"
                      step="0.05"
                      value={line.start}
                      onChange={(e) =>
                        setLine({
                          start: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </label>
                </div>
                <div className="voiceFormRow">
                  <label>
                    Language
                    <select
                      value={language}
                      onChange={(e) => {
                        const language = e.target.value,
                          voice =
                            health.voices_for_language?.[language]?.[0] || "";
                        setLanguage(language);
                        setVoice(voice);
                        setLine({ language, voice });
                      }}
                    >
                      {Object.keys(health.voices_for_language || {}).map(
                        (name) => (
                          <option key={name}>{name}</option>
                        ),
                      )}
                    </select>
                  </label>
                  <label>
                    Voice
                    <select
                      value={voice}
                      onChange={(e) => {
                        setVoice(e.target.value);
                        setLine({ voice: e.target.value });
                      }}
                    >
                      {voices.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Speed · {speed.toFixed(2)}×
                  <input
                    type="range"
                    min="0.5"
                    max="2"
                    step="0.05"
                    value={speed}
                    onChange={(e) => {
                      const speed = Number(e.target.value);
                      setSpeed(speed);
                      setLine({ speed });
                    }}
                  />
                </label>
                {line.audio && (
                  <audio className="voiceAudio" controls src={line.audio} />
                )}
                <button
                  className="btn primary voiceGenerate"
                  disabled={busy || !line.text.trim() || !voice}
                  onClick={generate}
                >
                  <Sparkles size={16} />
                  {busy
                    ? "Generating…"
                    : line.audio
                      ? "Regenerate line"
                      : "Generate with Kokoro"}
                </button>
              </>
            ) : (
              <p className="voiceEmpty">
                Add dialogue to this scene to generate speech.
              </p>
            )}
            {error && (
              <div className="voiceServiceError" role="alert">
                {error}
              </div>
            )}
          </section>
          <section className="voiceCard">
            <div className="voiceHeading">
              <AudioLines size={18} />
              <div>
                <strong>Caption cues</strong>
                <small>Project timeline seconds · edit timing and text</small>
              </div>
              <span className="grow" />
              <B tip="Download SRT" onClick={downloadSrt}>
                <Download size={16} />
              </B>
            </div>
            <label>
              Caption style
              <select
                value={p.captionStyle || "clean"}
                onChange={(e) => useStyle(e.target.value)}
              >
                {captionPresets.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
                {(p.captionStyles || [])
                  .filter(
                    (x) => !captionPresets.some((preset) => preset.id === x.id),
                  )
                  .map((style) => (
                    <option key={style.id} value={style.id}>
                      {style.name}
                    </option>
                  ))}
              </select>
              <small>Using {styleName} for preview and export</small>
            </label>
            <div className="voiceFormRow">
              <label>
                Font
                <select
                  value={activeStyle.font}
                  onChange={(e) => editStyle({ font: e.target.value })}
                >
                  {["Arial", "Georgia", "Impact", "Nirmala UI"].map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <label>
                Grouping
                <select
                  value={activeStyle.grouping}
                  onChange={(e) =>
                    editStyle({
                      grouping: e.target.value as CaptionStyle["grouping"],
                    })
                  }
                >
                  <option value="line">Line</option>
                  <option value="word">Word highlight</option>
                </select>
              </label>
            </div>
            <div className="voiceFormRow">
              <label>
                Placement
                <select
                  value={activeStyle.placement}
                  onChange={(e) =>
                    editStyle({
                      placement: e.target.value as CaptionStyle["placement"],
                    })
                  }
                >
                  <option value="top">Top</option>
                  <option value="center">Center</option>
                  <option value="bottom">Bottom</option>
                </select>
              </label>
              <label>
                Size · {activeStyle.size}%
                <input
                  type="range"
                  min="2"
                  max="8"
                  step="0.25"
                  value={activeStyle.size}
                  onChange={(e) => editStyle({ size: Number(e.target.value) })}
                />
              </label>
            </div>
            <div className="voiceFormRow">
              <label>
                Text color
                <input
                  type="color"
                  value={activeStyle.fillColor}
                  onChange={(e) => editStyle({ fillColor: e.target.value })}
                />
              </label>
              <label>
                Highlight
                <input
                  type="color"
                  value={activeStyle.highlightColor}
                  onChange={(e) =>
                    editStyle({ highlightColor: e.target.value })
                  }
                />
              </label>
            </div>
            <div className="voiceFormRow">
              <label>
                Outline
                <input
                  type="color"
                  value={activeStyle.outlineColor}
                  onChange={(e) => editStyle({ outlineColor: e.target.value })}
                />
              </label>
              <label>
                Outline width · {activeStyle.outlineWidth.toFixed(2)}
                <input
                  type="range"
                  min="0"
                  max="1.5"
                  step="0.05"
                  value={activeStyle.outlineWidth}
                  onChange={(e) =>
                    editStyle({ outlineWidth: Number(e.target.value) })
                  }
                />
              </label>
            </div>
            <div className="row wrap">
              <B className="bordered" onClick={saveStyle}>
                Save current style as…
              </B>
              <B
                onClick={() => {
                  const start = startOf(p, sceneIndex),
                    end = start + current.duration;
                  edit({
                    captionCues: [
                      ...cues,
                      reviseCue(
                        {
                          id: uid(),
                          start,
                          end,
                          words: [],
                          text: "",
                          speaker: "",
                          audioRef: "",
                        },
                        { text: current.caption || "New caption" },
                      ),
                    ],
                    captions: true,
                  });
                }}
              >
                Add caption
              </B>
            </div>
            <small>
              Generated dialogue uses estimated word times. Adjust the start and
              end of each word, or transcribe the audio to measure them.
            </small>
            <div className="captionList">
              {cues.length ? (
                cues.map((cue) => (
                  <article className="captionCue" key={cue.id}>
                    <div className="captionCueTop">
                      <strong>{cue.speaker || "Caption"}</strong>
                      <B
                        tip="Remove cue"
                        onClick={() =>
                          edit({
                            captionCues: cues.filter((x) => x.id !== cue.id),
                          })
                        }
                      >
                        Remove
                      </B>
                    </div>
                    <textarea
                      aria-label="Caption text"
                      value={cue.text}
                      onChange={(e) =>
                        changeCue(cue.id, { text: e.target.value })
                      }
                      rows={2}
                    />
                    <div className="voiceFormRow">
                      <label>
                        In
                        <input
                          type="number"
                          min="0"
                          step="0.05"
                          value={cue.start}
                          onChange={(e) =>
                            changeCue(cue.id, {
                              start: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </label>
                      <label>
                        Out
                        <input
                          type="number"
                          min={cue.start + 0.01}
                          step="0.05"
                          value={cue.end}
                          onChange={(e) =>
                            changeCue(cue.id, {
                              end: Math.max(
                                cue.start + 0.01,
                                Number(e.target.value) || cue.end,
                              ),
                            })
                          }
                        />
                      </label>
                    </div>
                    {cue.words?.map((word, wordIndex) => (
                      <div className="captionWord" key={wordIndex}>
                        <input
                          aria-label="Word"
                          value={word.text}
                          onChange={(e) =>
                            changeCue(cue.id, {
                              words: cue.words.map((w, ix) =>
                                ix === wordIndex
                                  ? {
                                      ...w,
                                      text: e.target.value,
                                      source: "edited",
                                    }
                                  : w,
                              ),
                            })
                          }
                        />
                        <input
                          aria-label="Word start"
                          type="number"
                          min="0"
                          step="0.02"
                          value={word.start}
                          onChange={(e) =>
                            changeCue(cue.id, {
                              words: cue.words.map((w, ix) =>
                                ix === wordIndex
                                  ? {
                                      ...w,
                                      start: Math.max(
                                        0,
                                        Math.min(
                                          w.end - 0.001,
                                          Number(e.target.value) || 0,
                                        ),
                                      ),
                                      source: "edited",
                                    }
                                  : w,
                              ),
                            })
                          }
                        />
                        <input
                          aria-label="Word end"
                          type="number"
                          min={word.start + 0.01}
                          step="0.02"
                          value={word.end}
                          onChange={(e) =>
                            changeCue(cue.id, {
                              words: cue.words.map((w, ix) =>
                                ix === wordIndex
                                  ? {
                                      ...w,
                                      end: Math.max(
                                        w.start + 0.01,
                                        Number(e.target.value) || w.end,
                                      ),
                                      source: "edited",
                                    }
                                  : w,
                              ),
                            })
                          }
                        />
                      </div>
                    ))}
                    <small>
                      {cue.words?.length || 0} editable word spans
                      {cue.audioRef && (
                        <>
                          {" "}
                          ·{" "}
                          <a href={cue.audioRef} target="_blank">
                            audio
                          </a>
                        </>
                      )}
                    </small>
                  </article>
                ))
              ) : (
                <p className="voiceEmpty">
                  Generate dialogue to create aligned caption cues, or add cues
                  from a transcript.
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </Modal>
  );
}
