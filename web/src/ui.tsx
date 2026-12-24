import {
  useState,
  useEffect,
  type ReactNode,
  type ComponentProps,
} from "react";
import { Dialog, Popover, Tooltip } from "radix-ui";
import { CircleHelp, X } from "lucide-react";

export async function api<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  const form = body instanceof FormData;
  const r = await fetch("/api/" + path, {
    method,
    headers: form || !body ? {} : { "Content-Type": "application/json" },
    body: form ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(path.startsWith("hyperframes/export/") ? 1860000 :
      path.startsWith("hyperframes/") || path==="voice/generate" ? 400000 : 60000),
  });
  const result = await r.json().catch(() => null);
  if (!r.ok) {
    const d = result?.detail;
    throw Error(
      Array.isArray(d)
        ? d
            .map((x) =>
              typeof x === "string" ? x : x.loc?.join(".") + " " + x.msg,
            )
            .join(" · ")
        : typeof d === "string"
          ? d
          : "Request failed (" + r.status + ")",
    );
  }
  return result;
}
export function notice(msg: unknown) {
  window.dispatchEvent(
    new CustomEvent("notice", {
      detail: msg instanceof Error ? msg.message : String(msg),
    }),
  );
}
export function Toast() {
  const [text, set] = useState("");
  useEffect(() => {
    let timer = 0;
    const fn = (e: Event) => {
      set((e as CustomEvent).detail);
      clearTimeout(timer);
      timer = window.setTimeout(() => set(""), 4000);
    };
    window.addEventListener("notice", fn);
    return () => window.removeEventListener("notice", fn);
  }, []);
  return text ? (
    <div className="toast" role="status" onClick={() => set("")}>
      {text}
    </div>
  ) : null;
}
export function B({
  tip,
  className = "",
  ...props
}: ComponentProps<"button"> & { tip?: string }) {
  const b = (
    <button
      type="button"
      className={"btn " + className}
      aria-label={tip}
      {...props}
    />
  );
  return tip ? (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{b}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="tooltip" sideOffset={5}>
          {tip}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  ) : (
    b
  );
}
export function Pop({
  label,
  trigger,
  children,
  align = "end",
}: {
  label: string;
  trigger: ReactNode;
  children: ReactNode;
  align?: "start" | "end" | "center";
}) {
  return (
    <Popover.Root>
      <Popover.Trigger className="btn" aria-label={label} title={label}>
        {trigger}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align={align}
          collisionPadding={10}
          className="popup"
          sideOffset={5}
          onClick={(e) => {
            if ((e.target as Element).closest("button"))
              (
                e.currentTarget.querySelector(".closepop") as HTMLElement
              )?.click();
          }}
        >
          {children}
          <Popover.Close className="closepop" hidden />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
export const Tip = ({ children }: { children: ReactNode }) => (
  <Pop label="More information" trigger={<CircleHelp size={14} />}>
    <div className="help">{children}</div>
  </Pop>
);
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog.Root open onOpenChange={(v) => !v && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          aria-describedby={undefined}
          className={"modal " + (wide ? "wide" : "")}
          onInteractOutside={(e) => {
            if ((e.target as Element).closest(".popup")) e.preventDefault();
          }}
        >
          <header>
            <Dialog.Title>{title}</Dialog.Title>
            <B tip="Close" onClick={close}>
              <X />
            </B>
          </header>
          <div className="modalBody">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function F({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <div className="label">{label}</div>
      {children}
    </div>
  );
}
export function Input({
  label,
  value,
  set,
  ...props
}: Omit<ComponentProps<"input">, "value"> & {
  label: string;
  value: string;
  set: (v: string) => void;
}) {
  return (
    <F label={label}>
      <input
        aria-label={label}
        value={value}
        onChange={(e) => set(e.target.value)}
        {...props}
      />
    </F>
  );
}
export function Area({
  label,
  value,
  set,
  placeholder,
  rows = 3,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <F label={label}>
      <textarea
        aria-label={label}
        rows={rows}
        placeholder={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </F>
  );
}
export function Num({
  label,
  value,
  set,
  min = 0,
  max = 3600,
  step = 0.1,
  unit = "",
}: {
  label: string;
  value: number;
  set: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}) {
  const [draft, write] = useState<string>();
  return (
    <F label={label}>
      <div className="control">
        <input
          type="number"
          aria-label={label}
          value={draft ?? Number(value.toFixed(3))}
          step={step}
          min={min}
          max={max}
          onChange={(e) => {
            write(e.target.value);
            const v = e.target.valueAsNumber;
            if (v >= min && v <= max) set(v);
          }}
          onBlur={() => write(undefined)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        {unit}
      </div>
    </F>
  );
}
export function Select<T extends string>({
  label,
  value,
  set,
  options,
}: {
  label: string;
  value: T;
  set: (v: T) => void;
  options: readonly (T | [T, string])[];
}) {
  return (
    <F label={label}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => set(e.target.value as T)}
      >
        {options.map((opt) => {
          const [v, l] = typeof opt === "string" ? [opt, opt] : opt;
          return (
            <option value={v} key={v}>
              {l}
            </option>
          );
        })}
      </select>
    </F>
  );
}
export function Check({
  value,
  set,
  label,
}: {
  value: boolean;
  set: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => set(e.target.checked)}
      />
      {label}
    </label>
  );
}
export async function copy(s: string) {
  try {
    await navigator.clipboard.writeText(s);
    notice("Copied to clipboard");
  } catch {
    notice("Clipboard blocked. Select and copy manually.");
  }
}
export function download(data: unknown, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function pick(accept: string, onFile: (f: File) => Promise<void>) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = accept;
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) onFile(file).catch(notice);
  };
  input.click();
}
export async function send<T>(file: File, path = "assets") {
  const body = new FormData();
  body.append("file", file);
  return api<T>(path, body);
}
export const move = <T,>(list: T[], i: number, j: number) => {
  const a = [...list];
  if (j >= 0 && j < a.length) a.splice(j, 0, ...a.splice(i, 1));
  return a;
};
