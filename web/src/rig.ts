export type Bone = {
  name: string;
  parent: string;
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  color: string;
  src: string;
};
export type Keys = Record<string, number[]>;
export type Rig = { family: string; bones: Bone[] };
export type Clip = { family: string; seconds: number; keys: Keys };
export function compile(r: Rig, c: Clip) {
  const data = r.bones.map((b) => [
    b.name,
    b.parent,
    b.x,
    b.y,
    b.angle,
    b.length,
    b.width,
    b.color,
    b.src,
    c.keys[b.name] || [0, 0, 0, 0, 0],
  ]);
  return (
    "# MotionStudio rig " +
    JSON.stringify([r, c]) +
    "\nBONES = " +
    JSON.stringify(data) +
    "\nSECONDS = " +
    c.seconds +
    `
def pose(api, parent, phase):
    for bone in BONES:
        if bone[1] == parent:
            api.save()
            api.translate(bone[2], bone[3])
            k = int(phase)
            f = phase - k
            api.rotate(bone[4] + bone[9][k]*(1-f) + bone[9][k+1]*f)
            w = bone[6]
            if bone[8]:
                api.image(bone[8], 0, -w/2, bone[5], w)
            else:
                api.box(-w/2, -w/2, bone[5]+w, w, bone[7], w/2)
                if bone[0] == 'head':
                    api.circle(w*.17, w*.2, w*.055, '#283854')
                    api.circle(w*.17, -w*.2, w*.055, '#283854')
            pose(api, bone[0], phase)
            api.restore()

def draw(canvas, t, progress, scene, api):
    api.save()
    api.translate(640, 380)
    pose(api, '', min(3.9999, (scene.get('local', t) % SECONDS) / SECONDS * 4))
    api.restore()
`
  );
}
export function parse(source: string) {
  if (!source.startsWith("# MotionStudio rig ")) return;
  try {
    const [rig, clip] = JSON.parse(source.split("\n")[0].slice(19)) as [
      Rig,
      Clip,
    ];
    if (validRig(rig) && compatible(rig, clip)) return [rig, clip] as const;
  } catch {
    return;
  }
}
export function validRig(r: Rig) {
  const seen = new Set([""]);
  return (
    Array.isArray(r?.bones) &&
    r.bones.length > 0 &&
    r.bones.length <= 64 &&
    r.bones.every((b) => {
      if (
        typeof b?.name !== "string" ||
        typeof b.src !== "string" ||
        ![b.angle, b.x, b.y, b.length, b.width].every(Number.isFinite) ||
        !b.name.trim() ||
        seen.has(b.name) ||
        !seen.has(b.parent)
      )
        return false;
      seen.add(b.name);
      return true;
    })
  );
}

export function compatible(r: Rig, c: Clip) {
  return (
    c?.family === r.family &&
    Number.isFinite(c.seconds) &&
    c.seconds > 0 &&
    c.keys &&
    Object.entries(c.keys).every(
      ([name, values]) =>
        r.bones.some((b) => b.name === name) &&
        Array.isArray(values) &&
        values.length === 5 &&
        values.every(Number.isFinite),
    )
  );
}
