import { useEffect, useMemo, useState } from "react";
import { Plus, Upload } from "lucide-react";
import { B, Modal, Input, Select, Num, notice, pick } from "./ui";
import { useStudio } from "./studio";
import { layer, uid, type LibraryElement } from "./model";
import { createElement, listElements } from "./libraryApi";
import { ElementPreview } from "./Library";

import {
  type Bone,
  type Rig,
  type Clip,
  compile,
  parse,
  validRig,
  compatible as fits,
} from "./rig";
const bone = (
  name: string,
  parent: string,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  color: string,
): Bone => ({ name, parent, x, y, angle, length, width, color, src: "" });
const blue = "#5366ac",
  gold = "#f8b466",
  dark = "#283854";
const human: Rig = {
  family: "Human",
  bones: [
    bone("body", "", 0, -15, -90, 180, 92, blue),
    bone("head", "body", 228, 0, 0, 1, 105, gold),
    bone("left arm", "body", 145, -48, 153, 118, 32, blue),
    bone("left hand", "left arm", 120, 0, 0, 12, 33, gold),
    bone("right arm", "body", 145, 48, -153, 118, 32, blue),
    bone("right hand", "right arm", 120, 0, 0, 12, 33, gold),
    bone("left leg", "body", 0, -25, 175, 168, 40, dark),
    bone("right leg", "body", 0, 25, -175, 168, 40, dark),
  ],
};
const animal: Rig = {
  family: "Quadruped",
  bones: [
    bone("body", "", -115, 0, 0, 215, 106, gold),
    bone("head", "body", 244, -54, -40, 36, 99, gold),
    bone("ear", "head", 21, -36, -100, 44, 25, dark),
    bone("tail", "body", 0, 0, 218, 116, 28, gold),
    ...[0, 1, 2, 3].map((n) =>
      bone(
        "leg " + (n + 1),
        "body",
        [18, 60, 161, 201][n],
        18,
        90,
        100,
        26,
        n % 2 ? gold : dark,
      ),
    ),
  ],
};
const families = [
  human,
  animal,
  { family: "Custom", bones: [bone("root", "", 0, 0, 0, 100, 30, blue)] },
];
const clips: { name: string; clip: Clip }[] = [
  {
    name: "Wave",
    clip: {
      family: "Human",
      seconds: 1.8,
      keys: { "right arm": [0, 100, 135, 100, 0], head: [0, 12, 2, 12, 0] },
    },
  },
  {
    name: "Stride",
    clip: {
      family: "Human",
      seconds: 1,
      keys: {
        "left leg": [24, 0, -24, 0, 24],
        "right leg": [-24, 0, 24, 0, -24],
        "left arm": [-19, 0, 19, 0, -19],
        "right arm": [19, 0, -19, 0, 19],
      },
    },
  },
  {
    name: "Trot",
    clip: {
      family: "Quadruped",
      seconds: 0.8,
      keys: {
        "leg 1": [25, 0, -25, 0, 25],
        "leg 2": [-25, 0, 25, 0, -25],
        "leg 3": [-25, 0, 25, 0, -25],
        "leg 4": [25, 0, -25, 0, 25],
        tail: [0, 16, 0, -16, 0],
      },
    },
  },
];
export default function RigLab() {
  const { l, assets, add, change, open } = useStudio();
  const existing = parse(l?.code || "");
  const [rig, update] = useState(existing?.[0] || human),
    [clip, motion] = useState<Clip>(
      existing?.[1] || { family: "Human", seconds: 2, keys: {} },
    );
  const [name, title] = useState(existing ? l!.name : "New character"),
    [clipName, rename] = useState("New motion"),
    [n, select] = useState(0);
  const [library, load] = useState<LibraryElement[]>([]);
  const [error, fail] = useState("");
  const b = rig.bones[n],
    angles = clip.keys[b.name] || [0, 0, 0, 0, 0];
  const code = useMemo(() => compile(rig, clip), [rig, clip]);
  const refresh = () =>
    listElements()
      .then(load)
      .catch((e) => fail(String(e)));
  useEffect(() => {
    void refresh();
  }, []);
  const preview = {
    id: "rig",
    kind: "character",
    name,
    code,
    data: {},
  } as LibraryElement;
  function patch(part: Partial<Bone>) {
    update({
      ...rig,
      bones: rig.bones.map((a) => (a === b ? { ...a, ...part } : a)),
    });
  }
  function setup(v: Rig) {
    if (!validRig(v))
      return fail(
        "Use unique bone names, with parents first. Limit each rig to 64 bones.",
      );
    select(0);
    update(v);
    motion({ family: v.family, seconds: 2, keys: {} });
    fail("");
  }
  const variants = [
    ...families,
    ...library
      .filter((e) => e.kind === "character" && e.data?.skeleton)
      .map(
        (e) =>
          ({ ...e.data.skeleton, title: e.name }) as Rig & { title: string },
      ),
  ];
  const motions = [
    ...clips,
    ...library
      .filter((e) => e.kind === "animation" && e.data?.boneClip)
      .map((e) => ({ name: e.name, clip: e.data.boneClip as Clip })),
  ];
  const compatible = motions.filter((a) => fits(rig, a.clip));
  async function save(type: "animation" | "character") {
    try {
      const identity = type === "character";
      await createElement({
        kind: type,
        name: identity ? name : clipName,
        code: identity ? compile(rig, { ...clip, keys: {} }) : "",
        source: "MotionStudio rig",
        data: identity ? { skeleton: rig } : { boneClip: clip },
        tags: [rig.family, "rig"],
      });
      await refresh();
      notice(
        identity ? "Character saved in its rest pose" : "Reusable motion saved",
      );
    } catch (e) {
      fail(String(e));
    }
  }
  async function importBones(file: File) {
    try {
      const src = JSON.parse(await file.text());
      if (!Array.isArray(src.bones) || src.bones.length > 64)
        throw Error("Choose a skeleton JSON export with up to 64 bones.");
      const bones = src.bones.map((x: any) =>
        bone(
          String(x.name),
          String(x.parent || ""),
          Number(x.x || 0),
          -Number(x.y || 0),
          -Number(x.rotation || 0),
          Math.max(1, Number(x.length || 1)),
          14,
          blue,
        ),
      );
      if (
        !bones.every((x: Bone) =>
          [x.x, x.y, x.angle, x.length].every(Number.isFinite),
        )
      )
        throw Error("Invalid bone coordinates");
      setup({ family: "Custom", bones });
    } catch (e) {
      fail(String(e));
    }
  }
  const good = validRig(rig) && code.length <= 64000;
  return (
    <Modal wide title="Character rig & motion" close={() => open("")}>
      <div className="two">
        <div className="stack">
          <Input label="Character name" value={name} set={title} />
          <div className="row wrap">
            <select
              aria-label="Load rig"
              value=""
              onChange={(e) => setup(variants[+e.target.value])}
            >
              <option disabled value="">
                Load skeleton…
              </option>
              {variants.map((x, i) => (
                <option key={i} value={i}>
                  {"title" in x ? String(x.title) : x.family}
                </option>
              ))}
            </select>
            <B className="bordered" onClick={() => pick(".json", importBones)}>
              <Upload />
              Rigby2D JSON
            </B>
          </div>
          <small>
            Import a skeleton in JSON format. Assign images to its bones here.
            Mesh weights and constraints stay in the source editor.
          </small>
          {good ? (
            <ElementPreview e={preview} />
          ) : (
            <p className="error">Check the skeleton and program size.</p>
          )}
          <B
            className="bordered"
            disabled={!good || !name.trim()}
            onClick={() => save("character")}
          >
            Save character without motion
          </B>
          <h3>Reusable motion · {rig.family}</h3>
          <select
            aria-label="Motion template"
            value=""
            onChange={(e) => {
              const x = compatible[+e.target.value];
              motion(x.clip);
              rename(x.name + " copy");
            }}
          >
            <option value="" disabled>
              Compatible clips ({compatible.length})
            </option>
            {compatible.map((a, i) => (
              <option key={i} value={i}>
                {a.name}
              </option>
            ))}
          </select>
          <div className="pair">
            <Input label="Clip name" value={clipName} set={rename} />
            <Num
              label="Loop length"
              unit="s"
              value={clip.seconds}
              min={0.1}
              max={60}
              set={(seconds) => motion({ ...clip, seconds })}
            />
          </div>
          <div className="row wrap">
            <B
              className="bordered"
              disabled={!good || !clipName.trim()}
              onClick={() => save("animation")}
            >
              Save motion
            </B>
            <B onClick={() => motion({ ...clip, keys: {} })}>Reset pose</B>
          </div>
        </div>
        <div className="stack">
          <div className="row">
            <h2 className="grow">Bones</h2>
            <B
              disabled={rig.bones.length >= 64}
              onClick={() => {
                select(rig.bones.length);
                update({
                  ...rig,
                  bones: [
                    ...rig.bones,
                    bone(
                      "bone-" + uid().slice(0, 5),
                      b.name,
                      b.length,
                      0,
                      0,
                      60,
                      18,
                      gold,
                    ),
                  ],
                });
              }}
            >
              <Plus />
              Child bone
            </B>
          </div>
          <Select
            label="Edit bone"
            value={String(n)}
            options={rig.bones.map(
              (x, i) => [String(i), x.name] as [string, string],
            )}
            set={(v) => select(+v)}
          />
          <B
            className="bordered"
            disabled={
              rig.bones.length === 1 ||
              rig.bones.some((x) => x.parent === b.name)
            }
            onClick={() => {
              const keys = { ...clip.keys };
              delete keys[b.name];
              motion({ ...clip, keys });
              update({ ...rig, bones: rig.bones.filter((x) => x !== b) });
              select(0);
            }}
          >
            Remove leaf bone
          </B>
          <Input
            label="Bone name"
            value={b.name}
            set={(value) => {
              if (
                !value ||
                value in Object.prototype ||
                rig.bones.some((a) => a.name === value)
              )
                return;
              const keys = { ...clip.keys };
              if (keys[b.name]) {
                keys[value] = keys[b.name];
                delete keys[b.name];
                motion({ ...clip, keys });
              }
              update({
                ...rig,
                bones: rig.bones.map((x) =>
                  x === b
                    ? { ...x, name: value }
                    : x.parent === b.name
                      ? { ...x, parent: value }
                      : x,
                ),
              });
            }}
          />
          <Select
            label="Parent"
            value={b.parent}
            options={[
              ["", "Canvas"],
              ...rig.bones.slice(0, n).map((a) => a.name),
            ]}
            set={(parent) => patch({ parent })}
          />
          <div className="pair">
            {(["x", "y", "length", "width", "angle"] as const).map((k) => (
              <Num
                key={k}
                label={k}
                min={k === "length" || k === "width" ? 1 : -1280}
                max={1280}
                step={1}
                value={b[k]}
                set={(v) => patch({ [k]: v })}
              />
            ))}
            <Input
              type="color"
              label="Color"
              value={b.color}
              set={(color) => patch({ color })}
            />
          </div>
          <Select
            label="Artwork"
            value={b.src}
            options={[
              ["", "Solid shape"],
              ...assets
                .filter((a) => a.kind === "image")
                .map((a) => [a.src, a.name] as [string, string]),
            ]}
            set={(src) => patch({ src })}
          />
          <h3>Rotation keyframes · degrees</h3>
          {angles.map((a, j) => (
            <div className="row" key={j}>
              <small>{((j * clip.seconds) / 4).toFixed(2)}s</small>
              <input
                aria-label={"Rotation key " + (j + 1)}
                type="range"
                min="-180"
                max="180"
                value={a}
                className="grow"
                onChange={(e) =>
                  motion({
                    ...clip,
                    keys: {
                      ...clip.keys,
                      [b.name]: angles.map((v, k) =>
                        k === j ? +e.target.value : v,
                      ),
                    },
                  })
                }
              />
              <span>{a}°</span>
            </div>
          ))}
          {error && <p className="error">{error}</p>}
          <B
            className="primary"
            disabled={!good || !name.trim()}
            onClick={() => {
              if (existing) change({ name, code });
              else add({ ...layer("character", "", name), code, size: 95 });
              open("");
            }}
          >
            {existing
              ? "Update selected character"
              : "Add rigged character to scene"}
          </B>
        </div>
      </div>
    </Modal>
  );
}
