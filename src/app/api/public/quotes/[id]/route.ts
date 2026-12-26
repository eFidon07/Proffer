import { route } from "@/server/http";
import { getPublicQuote } from "@/server/quotes";

export const GET = route(async (req, { params }: RouteContext<"/api/public/quotes/[id]">) => getPublicQuote(req, (await params).id));
