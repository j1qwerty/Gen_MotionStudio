import { Modal } from "../components/ui";

const SHORTCUTS = [
  ["Space", "Play / pause preview"],
  ["← / →", "Step 1 frame (Shift = 1 second)"],
  ["Ctrl + K", "Open Command Palette"],
  ["Ctrl + S", "Save project now"],
  ["Ctrl + Z", "Undo"],
  ["Ctrl + Shift + Z", "Redo"],
  ["Ctrl + Enter", "Run / preview code in editor"],
  ["Escape", "Close modal / clear selection"],
];

export function HelpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Keyboard Shortcuts & Quick Guide" size="sm">
      <div className="p-5 flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          {SHORTCUTS.map(([keys, desc]) => (
            <div
              key={keys}
              className="flex items-center justify-between px-3 py-2 rounded-lg bg-[var(--bg-panel)] border border-[var(--border)] text-[12px]"
            >
              <span className="text-[var(--text-secondary)]">{desc}</span>
              <kbd className="font-mono-code text-[10.5px] px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)]">
                {keys}
              </kbd>
            </div>
          ))}
        </div>
        <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed">
          Every element tab (Scenes, Characters, Styles, Palettes, Animations, Effects, Sounds, Dialogue, Snippets)
          supports live preview, sandboxed Python code editing, editable prompts with selected context, AI generation
          via Codex / Antigravity / OpenCode CLI or API keys, and full version history.
        </p>
      </div>
    </Modal>
  );
}
