"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DocumentMeta } from "@/components/quote/document";
import type { QuoteContent } from "@/lib/types";

/** Anything the editor can open: a quotation, or a template with sample details filled in. */
export type Draft = QuoteContent & DocumentMeta;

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
  const [saveState, setSaveState] = useState<"saved" | "saving" | "failed">("saved");
  const latest = useRef(initial);
  const saved = useRef(initial);
  const saveRef = useRef(save);

  useEffect(() => {
    latest.current = h.present;
    saveRef.current = save;
  });

  const flush = useCallback(async () => {
    if (saved.current === latest.current) return;
    const sending = latest.current;
    const previous = saved.current;
    saved.current = sending;
    const ok = await saveRef.current(sending);
    if (!ok) saved.current = previous;
    setSaveState(ok ? (latest.current === sending ? "saved" : "saving") : "failed");
  }, []);

  useEffect(() => {
    if (saved.current === h.present) return;
    const t = setTimeout(flush, 700);
    return () => clearTimeout(t);
  }, [h.present, flush]);

  // Save straight away when the tab closes or the editor is left.
  useEffect(() => {
    const now = () => void flush();
    window.addEventListener("pagehide", now);
    return () => {
      window.removeEventListener("pagehide", now);
      now();
    };
  }, [flush]);

  const update = useCallback((patch: Partial<T> | ((d: T) => Partial<T>), key = "") => {
    setSaveState("saving");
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
    setSaveState("saving");
    setH((s) =>
      s.past.length ? { past: s.past.slice(0, -1), present: s.past.at(-1)!, future: [s.present, ...s.future], key: "", at: 0 } : s,
    );
  }, []);

  const redo = useCallback(() => {
    setSaveState("saving");
    setH((s) =>
      s.future.length ? { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1), key: "", at: 0 } : s,
    );
  }, []);

  return { draft: h.present, update, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0, saveState, flush };
}

export type Update<T extends Draft = Draft> = (patch: Partial<T> | ((d: T) => Partial<T>), key?: string) => void;
