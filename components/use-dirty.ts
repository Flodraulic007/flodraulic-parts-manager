"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Editable copy of server data that saves itself.
 *
 *  - Autosave: every change is saved ~0.7 s after typing stops, and immediately when the
 *    page/tab is left (navigating to another section or project never loses work).
 *  - Undo / Redo: history of changes (typing bursts are grouped). Undo also autosaves.
 *  - Revert: back to how the record was when you first opened it in this session.
 *  - History survives moving between tabs and sections (kept in memory per `key`).
 */

export type SaveState = "idle" | "pending" | "saving" | "saved" | "error";

interface History<T> {
  past: T[];
  future: T[];
  original: T;
  current: T;
}

// Undo history per record. Kept in memory and in sessionStorage, so it survives moving between
// tabs/sections and a page refresh (it is cleared when the browser tab is closed).
const histories = new Map<string, History<unknown>>();
const MAX_STEPS = 50;
const storeKey = (k: string) => `fd-undo:${k}`;

function loadHistory(key: string) {
  if (histories.has(key)) return histories.get(key);
  try {
    const raw = sessionStorage.getItem(storeKey(key));
    if (raw) {
      const h = JSON.parse(raw) as History<unknown>;
      histories.set(key, h);
      return h;
    }
  } catch {}
  return undefined;
}

function saveHistory(key: string, h: History<unknown>) {
  h.past = h.past.slice(-MAX_STEPS);
  h.future = h.future.slice(-MAX_STEPS);
  histories.set(key, h);
  try {
    sessionStorage.setItem(storeKey(key), JSON.stringify(h));
  } catch {
    // storage full or unavailable: in-memory history still works
  }
}

const AUTOSAVE_MS = 700;
const GROUP_MS = 1200; // keystrokes closer together than this undo as one step
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function useEditable<T>(initial: T, onSave: (v: T) => Promise<boolean>, opts?: { key?: string; autosave?: boolean }) {
  const key = opts?.key;
  const autosave = opts?.autosave ?? true;

  const restored = key && typeof window !== "undefined" ? (loadHistory(key) as History<T> | undefined) : undefined;
  // Only reuse remembered history if the server still has what we last saw.
  const usable = restored && same(restored.current, initial) ? restored : undefined;

  const [value, setValueState] = useState<T>(initial);
  const [saved, setSaved] = useState<T>(initial);
  const [state, setState] = useState<SaveState>("idle");
  const [error, setError] = useState<string>("");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const hist = useRef<History<T>>(usable ?? { past: [], future: [], original: initial, current: initial });
  const [, force] = useState(0);
  const lastEdit = useRef(0);

  const live = useRef({ value, saved, saving: false, queued: false });
  live.current.value = value;
  live.current.saved = saved;
  const saveRef = useRef(onSave);
  saveRef.current = onSave;

  const dirty = !same(value, saved);

  const remember = () => {
    if (key) saveHistory(key, hist.current as History<unknown>);
    force((n) => n + 1);
  };

  // Server data changed (another save, another user) and we have nothing pending → adopt it.
  const initialKey = JSON.stringify(initial);
  useEffect(() => {
    if (same(live.current.value, live.current.saved)) {
      setValueState(initial);
      setSaved(initial);
      hist.current.current = initial;
      remember();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialKey]);

  const doSave = useCallback(async () => {
    const l = live.current;
    if (same(l.value, l.saved)) return;
    if (l.saving) {
      l.queued = true;
      return;
    }
    l.saving = true;
    setState("saving");
    const v = l.value;
    let ok = false;
    try {
      ok = await saveRef.current(v);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    l.saving = false;
    if (ok) {
      l.saved = v;
      setSaved(v);
      hist.current.current = v;
      remember();
      setSavedAt(Date.now());
      setError("");
      setState(same(l.value, v) ? "saved" : "pending");
    } else {
      setState("error");
    }
    if (l.queued || (ok && !same(l.value, v))) {
      l.queued = false;
      if (ok) setTimeout(() => doSave(), 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced autosave
  useEffect(() => {
    if (!autosave || !dirty) return;
    setState((s) => (s === "saving" ? s : "pending"));
    const t = setTimeout(() => doSave(), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [value, dirty, autosave, doSave]);

  // Save on leaving the page (client navigation unmounts the editor) and warn on tab close if still saving.
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (!same(live.current.value, live.current.saved)) {
        doSave();
        e.preventDefault();
      }
    };
    const vis = () => document.visibilityState === "hidden" && doSave();
    window.addEventListener("beforeunload", unload);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("visibilitychange", vis);
      if (autosave && !same(live.current.value, live.current.saved)) {
        // Leaving with an unsaved edit: save it, and remember it as current so undo history stays valid.
        hist.current.current = live.current.value;
        if (key) saveHistory(key, hist.current as History<unknown>);
        saveRef.current(live.current.value);
      }
    };
  }, [autosave, doSave]);

  /** User edit: records undo history (grouping fast typing into one step). */
  const setValue = useCallback((next: T) => {
    const prev = live.current.value;
    if (same(prev, next)) return;
    const now = Date.now();
    if (now - lastEdit.current > GROUP_MS || hist.current.past.length === 0) hist.current.past.push(prev);
    hist.current.future = [];
    lastEdit.current = now;
    live.current.value = next;
    setValueState(next);
    remember();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const jump = (next: T) => {
    lastEdit.current = 0;
    live.current.value = next;
    setValueState(next);
    remember();
  };

  const undo = useCallback(() => {
    const h = hist.current;
    const prev = h.past.pop();
    if (prev === undefined) return;
    h.future.push(live.current.value);
    jump(prev);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const redo = useCallback(() => {
    const h = hist.current;
    const next = h.future.pop();
    if (next === undefined) return;
    h.past.push(live.current.value);
    jump(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Back to how it was when first opened in this session (itself undoable). */
  const revert = useCallback(() => {
    const h = hist.current;
    if (same(live.current.value, h.original)) return;
    h.past.push(live.current.value);
    h.future = [];
    jump(h.original);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ctrl/Cmd+S saves now; Ctrl/Cmd+Z / Shift+Z undo/redo when not typing in a field
  // (inside a field the browser's own text undo applies first).
  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === "s") {
        e.preventDefault();
        doSave();
        return;
      }
      const el = document.activeElement as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if (typing) return;
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [doSave, undo, redo]);

  return {
    value,
    setValue,
    dirty,
    saving: state === "saving",
    state,
    error,
    savedAt,
    save: doSave,
    undo,
    redo,
    revert,
    canUndo: hist.current.past.length > 0,
    canRedo: hist.current.future.length > 0,
    canRevert: !same(value, hist.current.original),
    /** Kept for older callers: same as revert */
    reset: revert,
  };
}

export type Editable<T> = ReturnType<typeof useEditable<T>>;
