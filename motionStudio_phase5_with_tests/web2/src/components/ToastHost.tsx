import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

type ToastItem = { id: number; message: string; tone: "info" | "success" | "error" };

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    let seq = 1;
    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<{ message: string; tone: "info" | "success" | "error" }>).detail;
      if (!detail?.message) return;
      const id = seq++;
      setItems((prev) => [...prev.slice(-3), { id, message: detail.message, tone: detail.tone || "info" }]);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((x) => x.id !== id));
      }, 3800);
    };
    window.addEventListener("ms:toast", onToast);
    return () => window.removeEventListener("ms:toast", onToast);
  }, []);

  if (!items.length) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2 max-w-sm pointer-events-none">
      {items.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto animate-toast-in flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-[12px] shadow-2xl backdrop-blur ${
            t.tone === "success"
              ? "bg-[#0d241c]/95 border-[var(--emerald)]/45 text-emerald-100"
              : t.tone === "error"
                ? "bg-[#2a0f18]/95 border-[var(--rose)]/45 text-rose-100"
                : "bg-[var(--bg-elevated)]/95 border-[var(--border-strong)] text-[var(--text-primary)]"
          }`}
        >
          {t.tone === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-[var(--emerald)] shrink-0" />
          ) : t.tone === "error" ? (
            <AlertCircle className="w-4 h-4 text-[var(--rose)] shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[var(--accent)] shrink-0" />
          )}
          <span className="flex-1 leading-snug">{t.message}</span>
          <button
            type="button"
            onClick={() => setItems((prev) => prev.filter((x) => x.id !== t.id))}
            className="opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
