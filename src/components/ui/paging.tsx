"use client";

import { useState } from "react";
import { useApp } from "@/stores/app-store";
import { Button } from "./button";

const SIZE = 50;

/** Shows a long list a part at a time. It goes back to the first part when `key` changes, such as after a search. */
export function useParts<T>(rows: T[], key: string) {
  const [state, setState] = useState({ key, count: SIZE });
  const count = state.key === key ? state.count : SIZE;
  const left = rows.length - count;
  return {
    visible: left > 0 ? rows.slice(0, count) : rows,
    more: left > 0 && (
      <div className="flex flex-wrap items-center justify-center gap-3 py-5 text-sm text-muted">
        Showing {count.toLocaleString("en")} of {rows.length.toLocaleString("en")}
        <Button variant="secondary" size="sm" onClick={() => setState({ key, count: count + SIZE })}>Show {Math.min(SIZE, left)} more</Button>
      </div>
    ),
  };
}

/** Says that counts and searches are not complete yet. Only businesses with hundreds of quotations see it. */
export function OlderQuotes() {
  const older = useApp((s) => s.older);
  const retry = useApp((s) => s.loadOlder);
  if (older === "done") return null;
  return (
    <p role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-md bg-panel px-4 py-2.5 text-sm">
      {older === "loading" ? "Loading your older quotations. Totals and searches are complete once this message goes." : "Some older quotations did not load, so totals and searches are not complete."}
      {older === "failed" && <Button variant="secondary" size="sm" onClick={() => void retry()}>Try again</Button>}
    </p>
  );
}
