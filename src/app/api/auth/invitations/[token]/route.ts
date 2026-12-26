import { clientIp, limit, route } from "@/server/http";
import { getInvitation } from "@/server/invitations";

export const GET = route(async (req, { params }: RouteContext<"/api/auth/invitations/[token]">) => {
  await limit(`invitation:${clientIp(req)}`, 30, 60);
  return getInvitation((await params).token);
});
