"use client";

import { useEffect, type ReactNode } from "react";
import { ErrorState, PageSkeleton } from "@/components/ui/misc";
import type { Scope } from "@/lib/api";
import { useApp } from "@/stores/app-store";

/** Loads everything a side of the product needs, and shows loading and error states. */
export function DataGate({ scope, children, fallback }: { scope: Scope; children: ReactNode; fallback?: ReactNode }) {
  const status = useApp((s) => s.status[scope]);
  const error = useApp((s) => s.error);
  const load = useApp((s) => s.load);

  useEffect(() => {
    if (useApp.getState().status[scope] === "idle") void load(scope);
    // Picks up client responses made while this tab was in the background.
    const refresh = () => document.visibilityState === "visible" && void load(scope, { silent: true });
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [scope, load]);

  if (status === "error") return <ErrorState message={error} onRetry={() => void load(scope)} />;
  if (status !== "ready") return fallback ?? <PageSkeleton />;
  return children;
}
