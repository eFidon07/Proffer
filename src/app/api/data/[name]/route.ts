import { saveRecord } from "@/server/data";
import { route } from "@/server/http";

export const PUT = route(async (req, { params }: RouteContext<"/api/data/[name]">) => saveRecord(req, (await params).name));
