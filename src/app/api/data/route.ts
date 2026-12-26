import { load } from "@/server/data";
import { route } from "@/server/http";

/** Everything one side of the product shows, in a single request. */
export const GET = route((req) => load(req.headers, new URL(req.url).searchParams.get("scope") === "admin" ? "admin" : "app"));
