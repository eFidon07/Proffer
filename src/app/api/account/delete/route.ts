import { readBody, route } from "@/server/http";
import { deleteOwn } from "@/server/privacy";
import { passwordOnly } from "@/server/schemas";

export const POST = route(async (req) => deleteOwn(req, (await readBody(req, passwordOnly)).password));
