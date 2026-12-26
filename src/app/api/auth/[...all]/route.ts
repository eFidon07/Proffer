import { handleAuth } from "@/server/auth";
import { getDb } from "@/server/db";
import { route } from "@/server/http";

/** Sign-in, sign-up, passwords and email confirmation. Better Auth does the work. */
const handler = route(async (req: Request) => {
  await getDb();
  return handleAuth(req);
});

export { handler as GET, handler as POST };
