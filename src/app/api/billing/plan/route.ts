import { changePlan } from "@/server/billing";
import { readBody, route } from "@/server/http";
import { planChoice } from "@/server/schemas";
import { requireSession } from "@/server/session";

export const POST = route(async (req) => {
  const session = await requireSession(req.headers);
  return changePlan(session, (await readBody(req, planChoice)).plan);
});
