import type { Project } from "./model";
export type Obj = Record<string, any>;
export type Diff = { keys: string[]; before: any; after: any };
export const format = (v: unknown) => JSON.stringify(v, null, 2);
export const isObj = (v: any) =>
  !!v && typeof v === "object" && !Array.isArray(v);
export const safe = (k: string) =>
  !["__proto__", "constructor", "prototype"].includes(k);
export function diffs(a: any, b: any, path: string[] = []): Diff[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (isObj(a) && isObj(b))
    return Array.from(new Set([...Object.keys(a), ...Object.keys(b)])).flatMap(
      (k) => diffs(a[k], b[k], [...path, k]),
    );
  if (
    Array.isArray(a) &&
    Array.isArray(b) &&
    a.length === b.length &&
    a.every((v, i) => v?.id === b[i]?.id)
  )
    return a.flatMap((v, i) => diffs(v, b[i], [...path, String(i)]));
  return [{ keys: path, before: a, after: b }];
}
export function Comparison({ a, b }: { a: Project; b: Project }) {
  const changes = diffs(a, b);
  return (
    <div className="diffList">
      {!changes.length && <p>Identical to current project</p>}
      {changes.map((d) => (
        <Delta key={d.keys.join(".")} d={d} />
      ))}
    </div>
  );
}
export function Delta({ d }: { d: Diff }) {
  return (
    <div className="delta">
      <b>{d.keys.join(" › ")}</b>
      <del>{format(d.before) ?? "Missing"}</del>
      <ins>{format(d.after) ?? "Removed"}</ins>
    </div>
  );
}
