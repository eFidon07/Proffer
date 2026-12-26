import { runDaily } from "@/server/daily";
import { route } from "@/server/http";

/** Called every morning by netlify/functions/daily.mts. */
export const GET = route(runDaily);
