import { getDb } from "@/server/db";
import { missingSettings } from "@/server/env";
import { route } from "@/server/http";
import { report } from "@/server/report";

/** Open this after deploying to see whether anything is missing. Uptime monitors can watch it too. */
export const GET = route(async () => {
  const missing = missingSettings();
  const database = await getDb().then(
    async (d) => !!(await d.db.command({ ping: 1 })),
    (e: unknown) => {
      report("The database did not answer.", e);
      return false;
    },
  );
  const ok = database && !missing.length;
  return Response.json({ ok, database, missing }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
});
