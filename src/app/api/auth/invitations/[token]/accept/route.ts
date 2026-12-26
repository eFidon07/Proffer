import { clientIp, limit, readBody, route } from "@/server/http";
import { acceptInvitation } from "@/server/invitations";
import { accept } from "@/server/schemas";

export const POST = route(async (req, { params }: RouteContext<"/api/auth/invitations/[token]/accept">) => {
  await limit(`invitation:${clientIp(req)}`, 30, 60);
  const input = await readBody(req, accept);
  return acceptInvitation(req, (await params).token, input);
});
