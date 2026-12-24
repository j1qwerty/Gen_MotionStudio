export type CaptionWord = {
  start: number;
  end: number;
  text: string;
  confidence?: number | null;
  source?: "generated" | "aligned" | "edited";
};
export type CaptionCue = {
  id: string;
  start: number;
  end: number;
  text: string;
  speaker: string;
  audioRef: string;
  words: CaptionWord[];
};
export type CaptionStyle = {
  id: string;
  name: string;
  font: string;
  size: number;
  marginX: number;
  marginY: number;
  placement: "top" | "center" | "bottom";
  grouping: "line" | "word";
  highlightColor: string;
  fillColor: string;
  outlineColor: string;
  outlineWidth: number;
  shadow: boolean;
  entrance: string;
  exit: string;
};

export const captionPresets: CaptionStyle[] = [
  {
    id: "clean",
    name: "Clean",
    font: "Arial",
    size: 3.5,
    marginX: 5,
    marginY: 9,
    placement: "bottom",
    grouping: "line",
    highlightColor: "#ffd166",
    fillColor: "#ffffff",
    outlineColor: "#121018",
    outlineWidth: 0.3,
    shadow: true,
    entrance: "none",
    exit: "none",
  },
  {
    id: "word-pop",
    name: "Word pop",
    font: "Impact",
    size: 5,
    marginX: 5,
    marginY: 12,
    placement: "center",
    grouping: "word",
    highlightColor: "#ffcf46",
    fillColor: "#ffffff",
    outlineColor: "#16131d",
    outlineWidth: 0.55,
    shadow: true,
    entrance: "pop",
    exit: "none",
  },
  {
    id: "minimal",
    name: "Minimal",
    font: "Georgia",
    size: 3,
    marginX: 6,
    marginY: 6,
    placement: "bottom",
    grouping: "line",
    highlightColor: "#8ee3c1",
    fillColor: "#ffffff",
    outlineColor: "#111111",
    outlineWidth: 0.15,
    shadow: false,
    entrance: "fade",
    exit: "fade",
  },
];

export function formatSrtTime(seconds: number) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3600000),
    m = Math.floor(ms / 60000) % 60;
  const s = Math.floor(ms / 1000) % 60,
    rest = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(rest).padStart(3, "0")}`;
}
export function captionsToSrt(cues: CaptionCue[]) {
  return cues
    .slice()
    .sort((a, b) => a.start - b.start)
    .map(
      (c, i) =>
        `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${c.text}`,
    )
    .join("\n\n");
}

export function reviseCue(
  cue: CaptionCue,
  patch: Partial<CaptionCue>,
): CaptionCue {
  const start = Math.max(
    0,
    Math.min(patch.start ?? cue.start, (patch.end ?? cue.end) - 0.001),
  );
  const end = Math.max(start + 0.001, patch.end ?? cue.end);
  let words = patch.words ?? cue.words;
  if (patch.start !== undefined || patch.end !== undefined) {
    const map = (n: number) =>
      start + ((n - cue.start) * (end - start)) / (cue.end - cue.start);
    words = words.map((w) => ({
      ...w,
      start: map(w.start),
      end: map(w.end),
      source: "edited",
    }));
  }
  if (patch.text !== undefined) {
    const tokens = patch.text.trim().split(/\s+/).filter(Boolean);
    words = tokens.map((text, i) =>
      tokens.length === words.length
        ? { ...words[i], text, source: "edited" }
        : {
            text,
            start: start + (i * (end - start)) / tokens.length,
            end: start + ((i + 1) * (end - start)) / tokens.length,
            source: "edited",
          },
    );
  }
  const text =
    patch.text ?? (patch.words ? words.map((w) => w.text).join(" ") : cue.text);
  return { ...cue, ...patch, start, end, text, words };
}
