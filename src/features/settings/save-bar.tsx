"use client";

import { Button } from "@/components/ui/button";

/** Appears only when a form has unsaved changes. */
export function SaveBar({ dirty, onReset, onSave }: { dirty: boolean; onReset: () => void; onSave: () => void }) {
  if (!dirty) return null;
  return (
    <div role="status" className="sticky bottom-4 z-20 mt-8 flex items-center justify-between gap-3 rounded-lg bg-brand-900 py-2.5 pr-2.5 pl-5 text-sm text-white shadow-pop">
      You have unsaved changes
      <span className="flex gap-2">
        <Button variant="ghost" className="text-white hover:bg-white/10" onClick={onReset}>Discard</Button>
        <Button variant="canary" onClick={onSave}>Save changes</Button>
      </span>
    </div>
  );
}
