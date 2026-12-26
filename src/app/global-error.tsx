"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/report-error";

/** Shown when even the layout fails, so it cannot rely on the site's styles. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "Arial, sans-serif", padding: "20vh 24px", textAlign: "center", color: "#14221f" }}>
        <title>Something went wrong</title>
        <h1 style={{ fontSize: 24 }}>Something went wrong on our side</h1>
        <p>We have been told about it. Try again in a moment.</p>
        <button type="button" onClick={() => retry()} style={{ padding: "12px 20px", border: 0, borderRadius: 6, background: "#0e5f56", color: "#fff", fontSize: 16 }}>Try again</button>
      </body>
    </html>
  );
}
