import { readBody, route } from "@/server/http";
import { adminSignIn } from "@/server/invitations";
import { signIn } from "@/server/schemas";

export const POST = route(async (req) => adminSignIn(req, await readBody(req, signIn)));
