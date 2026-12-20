import {
  useRef,
  useEffect,
  type ReactNode,
  type ButtonHTMLAttributes,
} from "react";
import { X } from "lucide-react";
import { clock } from "./model";
export function Icon({
  title,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { title: string }) {
  return (
    <button
      {...props}
      title={title}
      aria-label={title}
      className={"icon " + className}
    >
      {children}
    </button>
  );
}
export function Modal({
  name,
  close,
  children,
}: {
  name: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={name}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal-inner">
        <div className="modal-bar">
          <h2>{name}</h2>
          <Icon title="Close" onClick={close}>
            <X />
          </Icon>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Num({
  value,
  set,
  min = -200,
  max = 3600,
  step = 0.1,
  label,
}: {
  value: number;
  set: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
}) {
  return (
    <input
      type="number"
      aria-label={label}
      value={+value.toFixed(3)}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        if (e.target.value !== "")
          set(Math.max(min, Math.min(max, +e.target.value)));
      }}
    />
  );
}
export const tc = (t: number, fps = 30) =>
  clock(t) + ":" + String(Math.floor((t % 1) * fps + 1e-5)).padStart(2, "0");
export const clean = (s: string) =>
  s.match(/```(?:python|py|json)?\s*\n([\s\S]*?)```/i)?.[1]?.trim() ?? s.trim();
export function download(name: string, content: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
