import { readBody, route } from "@/server/http";
import { emailQuote } from "@/server/quotes";
import { sendInput } from "@/server/schemas";
import { requireSession } from "@/server/session";

export const POST = route(async (req, { params }: RouteContext<"/api/quotes/[id]/send">) => {
  const session = await requireSession(req.headers);
  return emailQuote(session, (await params).id, await readBody(req, sendInput));
});
