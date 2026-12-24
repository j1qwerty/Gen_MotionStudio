import { useMemo } from "react";
import CodeMirror, { EditorView } from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { json } from "@codemirror/lang-json";
import { oneDark } from "@codemirror/theme-one-dark";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { lintPythonCode } from "../lib/templates";
import { useStudio } from "../store/studioStore";

export function CodeEditor({
  value,
  onChange,
  language = "python",
  expectedKind = "draw",
  readOnly = false,
  onRun,
  height = "100%",
  showLint = true,
}: {
  value: string;
  onChange?: (next: string) => void;
  language?: "python" | "json" | "text";
  expectedKind?: "draw" | "motion" | "audio";
  readOnly?: boolean;
  onRun?: () => void;
  height?: string;
  showLint?: boolean;
}) {
  const { theme } = useStudio();

  const extensions = useMemo(() => {
    if (language === "python") return [python(), EditorView.lineWrapping];
    if (language === "json") return [json(), EditorView.lineWrapping];
    return [EditorView.lineWrapping];
  }, [language]);

  const lintIssues = useMemo(() => {
    if (!showLint || language !== "python") return [];
    return lintPythonCode(value, expectedKind);
  }, [showLint, language, value, expectedKind]);

  return (
    <div
      className="flex flex-col h-full min-h-0 rounded-lg border border-[var(--border)] overflow-hidden bg-[var(--bg-input)]"
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && onRun) {
          e.preventDefault();
          onRun();
        }
      }}
    >
      <div className="flex-1 min-h-0 overflow-hidden">
        <CodeMirror
          value={value}
          height={height}
          theme={theme === "dark" ? oneDark : "light"}
          extensions={extensions}
          readOnly={readOnly}
          onChange={(v) => onChange?.(v)}
          basicSetup={{
            lineNumbers: true,
            highlightActiveLineGutter: true,
            foldGutter: true,
            bracketMatching: true,
            closeBrackets: true,
            tabSize: 4,
          }}
        />
      </div>
      {showLint && language === "python" && value.trim().length > 0 && (
        <div
          className={`flex items-center gap-2 px-3 py-1.5 border-t text-[11px] shrink-0 ${
            lintIssues.length
              ? "bg-[var(--amber-soft)] border-[var(--amber)]/30 text-[var(--amber)]"
              : "bg-[var(--bg-panel)] border-[var(--border)] text-[var(--emerald)]"
          }`}
        >
          {lintIssues.length ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                L{lintIssues[0].line}: {lintIssues[0].message}
                {lintIssues.length > 1 ? ` (+${lintIssues.length - 1} more)` : ""}
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Sandbox syntax check OK · Press Ctrl+Enter to preview</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
