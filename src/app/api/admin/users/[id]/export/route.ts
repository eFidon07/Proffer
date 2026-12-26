import { route } from "@/server/http";
import { exportFor } from "@/server/privacy";

export const GET = route(async (req, { params }: RouteContext<"/api/admin/users/[id]/export">) => exportFor(req, (await params).id));
