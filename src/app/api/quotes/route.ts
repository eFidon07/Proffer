import { route } from "@/server/http";
import { quotesPart } from "@/server/quotes";
import { requireSession } from "@/server/session";

/** Older quotations. The first part comes with everything else from `/api/data`. */
export const GET = route(async (req) => quotesPart((await requireSession(req.headers)).business._id, new URL(req.url).searchParams.get("after")));
