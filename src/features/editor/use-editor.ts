"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DocumentMeta } from "@/components/quote/document";
import type { Brand, QuoteContent } from "@/lib/types";

/** Anything the editor can open: a quotation, or a template with sample details filled in. */
export type Draft = QuoteContent & DocumentMeta & { brand?: Brand };

interface History<T> {
  past: T[];
  present: T;
  future: T[];
  key: string;
  at: number;
}

const LIMIT = 80;

/**
 * Holds the document being edited, with undo, redo and autosave.
 * Pass the same `key` for keystrokes in one field so they undo as a single step.
 */
export function useEditor<T extends Draft>(initial: T, save: (draft: T) => Promise<boolean>) {
  const [h, setH] = useState<History<T>>({ past: [], present: initial, future: [], key: "", at: 0 });
  const [savedDraft, setSavedDraft] = useState(initial);
  const [failedDraft, setFailedDraft] = useState<T | null>(null);
  const saveState: "saved" | "saving" | "failed" = h.present === savedDraft ? "saved" : h.present === failedDraft ? "failed" : "saving";
  const latest = useRef(initial);
  /** The newest version handed to `save`. */
  const saved = useRef(initial);
  const lastSave = useRef<Promise<boolean>>(Promise.resolve(true));
  const saveRef = useRef(save);

  useEffect(() => {
    latest.current = h.present;
    saveRef.current = save;
  });

  /** Saves pending edits. Resolves to true once everything on screen is safely stored. */
  const flush = useCallback(async () => {
    if (saved.current === latest.current) return lastSave.current;
    const sending = latest.current;
    const previous = saved.current;
    saved.current = sending;
    setFailedDraft(null);
    const job = saveRef.current(sending);
    lastSave.current = job;
    const ok = await job;
    if (ok) setSavedDraft(sending);
    else if (saved.current === sending) {
      saved.current = previous;
      setFailedDraft(sending);
    }
    return ok;
  }, []);

  useEffect(() => {
    if (saved.current === h.present) return;
    const t = setTimeout(flush, 700);
    return () => clearTimeout(t);
  }, [h.present, flush]);

  // Save straight away when the tab is hidden or closed, or the editor is left.
  useEffect(() => {
    const now = () => void flush();
    const onVisibility = () => document.visibilityState === "hidden" && now();
    window.addEventListener("pagehide", now);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", now);
      document.removeEventListener("visibilitychange", onVisibility);
      now();
    };
  }, [flush]);

  // Ask before closing the tab while something is still unsaved.
  useEffect(() => {
    if (saveState === "saved") return;
    const warn = (e: BeforeUnloadEvent) => {
      void flush();
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saveState, flush]);

  const update = useCallback((patch: Partial<T> | ((d: T) => Partial<T>), key = "") => {
    const at = Date.now();
    setH((s) => {
      const next = { ...s.present, ...(typeof patch === "function" ? patch(s.present) : patch) };
      const sameStep = key !== "" && key === s.key && at - s.at < 1500;
      return {
        past: sameStep ? s.past : [...s.past, s.present].slice(-LIMIT),
        present: next,
        future: [],
        key,
        at,
      };
    });
  }, []);

  const undo = useCallback(() => {
    setH((s) =>
      s.past.length ? { past: s.past.slice(0, -1), present: s.past.at(-1)!, future: [s.present, ...s.future], key: "", at: 0 } : s,
    );
  }, []);

  const redo = useCallback(() => {
    setH((s) =>
      s.future.length ? { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1), key: "", at: 0 } : s,
    );
  }, []);

  return { draft: h.present, update, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0, saveState, flush };
}

export type Update<T extends Draft = Draft> = (patch: Partial<T> | ((d: T) => Partial<T>), key?: string) => void;
