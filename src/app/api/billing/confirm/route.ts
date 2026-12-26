import { confirmPayment } from "@/server/billing";
import { readBody, route } from "@/server/http";
import { paymentReference } from "@/server/schemas";
import { requireSession } from "@/server/session";

export const POST = route(async (req) => {
  const session = await requireSession(req.headers);
  return confirmPayment(session, (await readBody(req, paymentReference)).reference);
});
