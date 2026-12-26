import { removeItem, saveItem } from "@/server/data";
import { route } from "@/server/http";

type Context = RouteContext<"/api/data/[name]/[id]">;

export const PUT = route(async (req, { params }: Context) => {
  const { name, id } = await params;
  return saveItem(req, name, id);
});

export const DELETE = route(async (req, { params }: Context) => {
  const { name, id } = await params;
  return removeItem(req, name, id);
});
