import { useMemo } from "react";
import { CodeXml } from "lucide-react";
import { useStudio } from "./studio";
import { B } from "./ui";
import { Stage } from "./Timeline";

/** Code motion graphics mode (REQ MODE-2): every element is authored through code. */
export default function CodeMode({
  loop,
  toggle,
  muted,
  mute,
}: {
  loop: boolean;
  toggle: () => void;
  muted: boolean;
  mute: () => void;
}) {
  const { p, s, assist, i } = useStudio();
  const codeEntries = useMemo(() => {
    const entries: { label: string; scope: any }[] = [
      { label: "Whole video · " + p.name, scope: { group: "project" } },
      { label: `Scene ${i + 1} · ${s.name}`, scope: { group: "scenes", id: s.id } },
    ];
    p.styles.forEach((a: any) => entries.push({ label: "Style · " + a.name, scope: { group: "styles", id: a.id } }));
    p.characters.forEach((a: any) => entries.push({ label: "Character · " + a.name, scope: { group: "characters", id: a.id } }));
    p.presets.forEach((a: any) =>
      entries.push({ label: (a.kind === "motion" ? "Animation · " : "Effect · ") + a.name, scope: { group: "presets", id: a.id } }),
    );
    p.audio.forEach((a: any) => entries.push({ label: "Audio · " + a.name, scope: { group: "audio", id: a.id } }));
    p.templates.forEach((a: any) => entries.push({ label: "Template · " + a.name, scope: { group: "templates", id: a.id } }));
    s.layers.forEach((a: any) => entries.push({ label: "Layer · " + a.name, scope: { group: "layers", id: a.id } }));
    return entries;
  }, [p, s, i]);

  return (
    <div className="modePage codeMode">
      <header className="modeHead">
        <div>
          <h2>Code motion graphics mode</h2>
          <p className="muted">Edit project code and preview the current scene here.</p>
        </div>
      </header>
      <div className="codeGrid">
        <aside className="codeProjectList stack">
          <h3>Project elements · edit with code</h3>
          {codeEntries.map((e) => (
            <button key={JSON.stringify(e.scope)} className="codeEntry" onClick={() => assist(e.scope, true)}>
              <CodeXml /> <span className="truncate">{e.label}</span>
            </button>
          ))}
          <p className="muted small">
            Opening an entry launches the Motion Lab editor for that scope: Python, JSON and prompt tabs with live
            preview, validation and versioning.
          </p>
          <h3>Library</h3>
          <p className="muted small">
            Open Library in the left navigation to browse built-in and user elements, add them to the project, or edit
            their code and versions.
          </p>
        </aside>
        <section className="codePreview" aria-label="Live scene preview">
          <Stage loop={loop} toggle={toggle} muted={muted} mute={mute} />
        </section>
      </div>
    </div>
  );
}
