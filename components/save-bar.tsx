"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, CloudUpload, History, Loader2, Redo2, Undo2 } from "lucide-react";
import type { SaveState } from "./use-dirty";
import { cx } from "./ui";

interface EditorLike {
  state: SaveState;
  error: string;
  savedAt: number | null;
  dirty: boolean;
  save: () => void;
  undo: () => void;
  redo: () => void;
  revert: () => void;
  canUndo: boolean;
  canRedo: boolean;
  canRevert: boolean;
}

function ago(t: number) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  return `${Math.round(s / 60)} min ago`;
}

/** Floating autosave status with Undo / Redo / Revert. Shows once something has been changed. */
export function SaveBar({ ed }: { ed: EditorLike }) {
  const [, tick] = useState(0);
  // Undo history is restored from the browser session, so only render after mounting (avoids hydration mismatch).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 10000);
    return () => clearInterval(t);
  }, []);

  if (!mounted || (!ed.canUndo && !ed.canRedo && ed.state === "idle")) return null;

  const status =
    ed.state === "saving" ? (
      <>
        <Loader2 className="size-4 animate-spin text-gray-300" /> Saving…
      </>
    ) : ed.state === "pending" ? (
      <>
        <CloudUpload className="size-4 text-amber-400" /> Unsaved changes…
      </>
    ) : ed.state === "error" ? (
      <>
        <AlertTriangle className="size-4 text-amber-400" />
        <span className="max-w-[260px] truncate" title={ed.error}>
          Not saved{ed.error ? `: ${ed.error}` : ""}
        </span>
        <button onClick={ed.save} className="rounded-md bg-white/10 px-2 py-0.5 text-xs font-semibold hover:bg-white/20">
          Retry
        </button>
      </>
    ) : (
      <>
        <Check className="size-4 text-emerald-400" /> All changes saved{ed.savedAt ? ` · ${ago(ed.savedAt)}` : ""}
      </>
    );

  const btn = "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition disabled:opacity-35 disabled:pointer-events-none";

  return (
    <div
      className="no-print fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-2xl bg-ink-900 py-1.5 pl-4 pr-1.5 text-sm text-white shadow-2xl ring-1 ring-white/10 lg:left-[calc(50%+8rem)]"
      role="status"
      aria-live="polite"
    >
      <span className="mr-2 flex items-center gap-2 whitespace-nowrap">{status}</span>
      <span className="mx-1 h-5 w-px bg-white/15" />
      <button className={cx(btn, "hover:bg-white/10")} onClick={ed.undo} disabled={!ed.canUndo} title="Undo (Ctrl+Z)">
        <Undo2 className="size-4" /> Undo
      </button>
      <button className={cx(btn, "hover:bg-white/10")} onClick={ed.redo} disabled={!ed.canRedo} title="Redo (Ctrl+Shift+Z)">
        <Redo2 className="size-4" /> Redo
      </button>
      <button
        className={cx(btn, "text-gray-300 hover:bg-white/10 hover:text-white")}
        onClick={() => confirm("Revert all changes made since you opened this? (You can undo the revert.)") && ed.revert()}
        disabled={!ed.canRevert}
        title="Back to how it was when you opened it"
      >
        <History className="size-4" /> Revert
      </button>
    </div>
  );
}
