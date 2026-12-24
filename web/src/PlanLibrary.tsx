import { useState, useEffect } from "react";
import {
  Plus,
  Upload,
  Search,
  Code2,
  Check,
  X,
  ArrowRight,
  BookOpen,
} from "lucide-react";
import {
  ElementEditor,
  ElementPreview,
  placeIntoProject,
  placeAssetIntoProject,
} from "./Library";
import { listElements } from "./libraryApi";
import { type LibraryElement, type StoryPlan, uid } from "./model";
import { useStudio } from "./studio";
import { api, B, Input, Area, notice } from "./ui";

export function References({
  plan,
  change,
}: {
  plan: StoryPlan;
  change: (patch: Partial<StoryPlan>) => void;
}) {
  const ctx = useStudio();
  const [elements, list] = useState<LibraryElement[]>([]),
    [query, search] = useState(""),
    [selected, choose] = useState(plan.refs[0] || ""),
    [editing, edit] = useState(false);
  const [filter, kind] = useState("All"),
    [error, fail] = useState("");
  const reload = () =>
    listElements()
      .then(list)
      .catch((e) => fail(e.message));
  useEffect(() => {
    void reload();
  }, []);
  const items = [
    ...ctx.assets.map((a) => ({ key: a.src, name: a.name, kind: a.kind })),
    ...elements.map((e) => ({ key: e.id, name: e.name, kind: e.kind })),
  ];
  const visible = items.filter(
    (a) =>
      (filter === "All" || filter === a.kind) &&
      (a.kind + " " + a.name).toLowerCase().includes(query.toLowerCase()),
  );
  const item = items.find((x) => x.key === selected) ?? visible[0];
  const asset = ctx.assets.find((a) => a.src === item?.key),
    element = elements.find((a) => a.id === item?.key);
  function toggle(k: string) {
    change({
      refs: plan.refs.includes(k)
        ? plan.refs.filter((id) => id !== k)
        : [...plan.refs, k],
    });
  }
  return (
    <div className="stack">
      <div className="row wrap">
        <h2 className="grow">Story references</h2>
        <B
          className="bordered"
          onClick={() =>
            ctx.upload((a) => {
              choose(a.src);
              kind("All");
              search("");
            })
          }
        >
          <Upload />
          Import
        </B>
      </div>
      <p>
        Choose what the agent can use. Place anything you want to keep exactly
        as it is directly in the scene.
      </p>
      <div className="row wrap">
        {plan.refs.map((k) => (
          <B className="active" key={k} onClick={() => toggle(k)}>
            {items.find((x) => x.key === k)?.name || k}
            <X />
          </B>
        ))}
      </div>
      <div className="row">
        <Search />
        <input
          aria-label="Search references"
          placeholder="Search the library"
          className="grow"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            choose("");
          }}
        />
        <select
          aria-label="Content type"
          value={filter}
          onChange={(e) => {
            kind(e.target.value);
            choose("");
          }}
        >
          {Array.from(new Set(["All", ...items.map((x) => x.kind)])).map(
            (k) => (
              <option key={k}>{k}</option>
            ),
          )}
        </select>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="referenceShelf">
        <div className="pickList">
          {visible.length === 0 && (
            <p>No matches. Import media or change the filter.</p>
          )}
          {visible.map((a) => (
            <button
              className={item?.key === a.key ? "active" : ""}
              key={a.key}
              onClick={() => choose(a.key)}
            >
              <span className="truncate">{a.name}</span>
              <small>{a.kind}</small>
              {plan.refs.includes(a.key) && <Check />}
            </button>
          ))}
        </div>
        {item && (
          <div className="stack refPreview">
            <h3>{item.name}</h3>
            {element && <ElementPreview key={element.id} e={element} />}
            {asset &&
              (asset.missing ? (
                <p className="error">Missing source file</p>
              ) : asset.kind === "image" ? (
                <img src={asset.src} alt={asset.name} />
              ) : asset.kind === "video" ? (
                <video src={asset.src} controls />
              ) : (
                <audio controls src={asset.src} />
              ))}
            <B
              className="primary"
              disabled={asset?.missing}
              onClick={() => toggle(item.key)}
            >
              {plan.refs.includes(item.key)
                ? "Remove reference"
                : "Use in plan"}
            </B>
            {element && (
              <B className="bordered" onClick={() => edit(true)}>
                <Code2 />
                Edit source
              </B>
            )}
            <B
              disabled={asset?.missing}
              onClick={() =>
                element
                  ? placeIntoProject(element, {
                      ...ctx,
                      targetLayerId: ctx.l?.id,
                    })
                  : asset && placeAssetIntoProject(asset, ctx)
              }
            >
              Place in {ctx.s.name}
              <ArrowRight />
            </B>
          </div>
        )}
      </div>
      {editing && element && (
        <ElementEditor
          e={element}
          onClose={() => {
            edit(false);
            void reload();
          }}
        />
      )}
    </div>
  );
}

type Skill = { name: string; source: string; instructions: string; id: string };
const builtins: Skill[] = [
  {
    id: "explainer",
    name: "Explain an idea",
    source: "MotionStudio",
    instructions:
      "Begin with a concrete question. Demonstrate the answer in three visual beats with concise on-screen labels. Close with a practical example. Give each scene a distinct composition.",
  },
  {
    id: "short",
    name: "Vertical short",
    source: "MotionStudio",
    instructions:
      "Open on the strongest image. Cut to a new visual every few seconds, leave the lower fifth clear, and use short captions with one idea per cut. End on the opening image for a seamless loop.",
  },
  {
    id: "dialogue",
    name: "Character dialogue",
    source: "MotionStudio",
    instructions:
      "Write dialogue for the selected characters with distinct voices. Preserve speaker names. Put each line in the scene dialogue list with a scene-relative start and leave time to speak.",
  },
  {
    id: "demo",
    name: "Product walkthrough",
    source: "MotionStudio",
    instructions:
      "Use the provided media in order. Show the end result, then each step to achieve it. Pair a single action with a short caption in every scene. Avoid invented claims.",
  },
];
export function Skills({ apply }: { apply: (s: string) => void }) {
  const [local, store] = useState<Skill[]>(() => {
    try {
      return JSON.parse(localStorage.studioSkills || "[]");
    } catch {
      return [];
    }
  });
  const [imported, load] = useState<Skill[]>([]),
    [q, search] = useState(""),
    [draft, select] = useState(builtins[0]),
    [error, fail] = useState("");
  function readSkills() {
    fail("");
    api<Skill[]>("integrations/skills")
      .then(load)
      .catch((e) => fail(e.message));
  }
  useEffect(readSkills, []);
  const items = [...local, ...builtins, ...imported].filter((s) =>
    (s.source + " " + s.name).toLowerCase().includes(q.toLowerCase()),
  );
  const save = () => {
    const skill = { ...draft, id: uid(), source: "My skills" };
    const next = [skill, ...local];
    localStorage.studioSkills = JSON.stringify(next);
    store(next);
    select(skill);
    notice("Saved to My skills");
  };
  const removeLocal = (id: string) => {
    const next = local.filter((s) => s.id !== id);
    localStorage.studioSkills = JSON.stringify(next);
    store(next);
    if (draft.id === id) select(next[0] || builtins[0]);
    notice("Removed saved skill");
  };
  return (
    <section className="skillPage">
      <aside className="stack">
        <div className="row">
          <h2 className="grow">Skills</h2>
          <B
            tip="Create skill"
            onClick={() =>
              select({
                name: "",
                id: "",
                source: "New skill",
                instructions: "",
              })
            }
          >
            <Plus />
          </B>
        </div>
        <input
          aria-label="Search skills"
          placeholder="Search workflows"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <div className="pickList">
          {!items.length && <p>Try a different search.</p>}
          {items.map((s) => (
            <button
              key={s.id}
              className={s.id === draft.id ? "active" : ""}
              onClick={() => select(s)}
            >
              <span>{s.name}</span>
              <small>{s.source}</small>
            </button>
          ))}
        </div>
      </aside>
      <div className="skillEditor">
        <div className="stack">
          <div className="row accent">
            <BookOpen />
            {draft.source}
          </div>
          <h1>{draft.name || "Create a skill"}</h1>
          <p>
            Review the instructions before adding them to the story. Planner
            includes this text in the agent prompt. Associated tools and source
            files are separate.
          </p>
          <Input
            label="Skill name"
            value={draft.name}
            set={(name) => select({ ...draft, name })}
          />
          <Area
            label="Instructions"
            rows={14}
            value={draft.instructions}
            set={(instructions) => select({ ...draft, instructions })}
          />
          <small>
            {draft.instructions.length.toLocaleString()} / 12,000 characters for
            a plan. Shorten long guides to the relevant instructions.
          </small>
          {error && (
            <div role="alert" className="row error">
              Could not load reference skills.<B onClick={readSkills}>Retry</B>
            </div>
          )}
          <div className="row wrap">
            <B
              className="bordered"
              onClick={save}
              disabled={!draft.name.trim() || !draft.instructions.trim()}
            >
              Save a copy
            </B>
            {draft.source === "My skills" && draft.id && (
              <B
                className="bordered"
                onClick={() => removeLocal(draft.id)}
              >
                Delete skill
              </B>
            )}
            <B
              className="primary"
              disabled={
                !draft.instructions.trim() || draft.instructions.length > 12000
              }
              onClick={() => apply(draft.instructions)}
            >
              Use in this story <ArrowRight />
            </B>
          </div>
        </div>
      </div>
    </section>
  );
}
