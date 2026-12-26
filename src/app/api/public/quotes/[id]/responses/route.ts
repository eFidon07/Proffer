import { readBody, route } from "@/server/http";
import { respond } from "@/server/quotes";
import { response } from "@/server/schemas";

export const POST = route(async (req, { params }: RouteContext<"/api/public/quotes/[id]/responses">) =>
  respond(req, (await params).id, await readBody(req, response)),
);
