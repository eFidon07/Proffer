import { runDaily } from "@/server/daily";
import { route } from "@/server/http";

/** Vercel calls this once a day. See vercel.json. */
export const GET = route(runDaily);
