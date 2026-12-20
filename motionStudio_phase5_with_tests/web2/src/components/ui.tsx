import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes, useEffect } from "react";
import { clsx } from "clsx";
import { Loader2, X } from "lucide-react";

type ButtonVariant = "default" | "primary" | "accent" | "ghost" | "danger" | "subtle";

export function Button({
  variant = "default",
  size = "sm",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "xs" | "sm" | "md";
}) {
  return (
    <button
      type={type}
      className={clsx(
        "inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors cursor-pointer disabled:opacity-45 disabled:pointer-events-none select-none",
        size === "xs" && "h-6 px-2 text-[11px]",
        size === "sm" && "h-7.5 px-2.5 text-[12px]",
        size === "md" && "h-9 px-3.5 text-[13px]",
        variant === "default" &&
          "bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)]",
        variant === "primary" &&
          "bg-[var(--accent)] text-white border border-transparent hover:bg-[var(--accent-hover)] shadow-sm",
        variant === "accent" &&
          "bg-[var(--accent-soft)] text-[var(--accent-hover)] border border-[var(--accent)]/35 hover:bg-[var(--accent)]/25",
        variant === "ghost" &&
          "bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]",
        variant === "subtle" &&
          "bg-[var(--bg-panel)] text-[var(--text-secondary)] border border-[var(--border)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]",
        variant === "danger" &&
          "bg-[var(--rose-soft)] text-[var(--rose)] border border-[var(--rose)]/30 hover:bg-[var(--rose)] hover:text-white",
        className,
      )}
      {...props}
    />
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "accent" | "cyan" | "emerald" | "amber" | "rose";
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
        tone === "neutral" && "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border)]",
        tone === "accent" && "bg-[var(--accent-soft)] text-[#c4b5fd] border border-[var(--accent)]/25",
        tone === "cyan" && "bg-[var(--cyan-soft)] text-[var(--cyan)] border border-[var(--cyan)]/25",
        tone === "emerald" && "bg-[var(--emerald-soft)] text-[var(--emerald)] border border-[var(--emerald)]/25",
        tone === "amber" && "bg-[var(--amber-soft)] text-[var(--amber)] border border-[var(--amber)]/25",
        tone === "rose" && "bg-[var(--rose-soft)] text-[var(--rose)] border border-[var(--rose)]/25",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Input({
  label,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <label className="flex flex-col gap-1 min-w-0">
      {label && <span className="text-[11px] font-medium text-[var(--text-secondary)]">{label}</span>}
      <input
        className={clsx(
          "h-8 w-full rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2.5 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none transition-colors",
          className,
        )}
        {...props}
      />
    </label>
  );
}

export function Textarea({
  label,
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="flex flex-col gap-1 min-w-0">
      {label && <span className="text-[11px] font-medium text-[var(--text-secondary)]">{label}</span>}
      <textarea
        className={clsx(
          "w-full rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2.5 py-2 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none transition-colors resize-y",
          className,
        )}
        {...props}
      />
    </label>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label?: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <label className={clsx("flex flex-col gap-1 min-w-0", className)}>
      {label && <span className="text-[11px] font-medium text-[var(--text-secondary)]">{label}</span>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-8 w-full rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none cursor-pointer"
      >
        {options.map(([val, lbl]) => (
          <option key={val} value={val} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
            {lbl}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 rounded accent-[var(--accent)] cursor-pointer"
      />
      <span className="text-[12px] text-[var(--text-primary)]">{label}</span>
      {hint && <span className="text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </label>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx("h-4 w-4 animate-spin-slow text-[var(--accent)]", className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center p-8 gap-3 h-full">
      <div className="w-11 h-11 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)]">
        {icon}
      </div>
      <div className="max-w-xs">
        <div className="text-[13px] font-semibold text-[var(--text-primary)]">{title}</div>
        {description && <p className="text-[12px] text-[var(--text-muted)] mt-1">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = "lg",
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: "sm" | "md" | "lg" | "xl" | "full";
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={clsx(
          "flex flex-col max-h-[90vh] w-full rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] overflow-hidden",
          size === "sm" && "max-w-md",
          size === "md" && "max-w-2xl",
          size === "lg" && "max-w-4xl",
          size === "xl" && "max-w-6xl",
          size === "full" && "max-w-[96vw] h-[92vh]",
        )}
        style={{ boxShadow: "var(--shadow-lg)" }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)] bg-[var(--bg-panel)] shrink-0">
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)] truncate">{title}</h2>
            {subtitle && <p className="text-[11px] text-[var(--text-muted)] truncate">{subtitle}</p>}
          </div>
          <Button variant="ghost" size="xs" onClick={onClose} aria-label="Close modal" className="h-7 w-7 p-0">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-auto">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-[var(--border)] bg-[var(--bg-panel)] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
