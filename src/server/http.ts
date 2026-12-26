import "server-only";
import { connection } from "next/server";
import type { ZodType } from "zod";
import { getDb } from "./db";
import { siteOrigins } from "./env";
import { report } from "./report";

/** An error whose message is safe to show to the person using the app. */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Netlify refuses bodies over 6 MB, or about 4.5 MB once encoded. Stopping below that gives a message people can act on. */
const MAX_BODY = 4_000_000;

export async function readBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const tooBig = () => new HttpError(413, "This is too large to save. Use fewer or smaller images.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) throw tooBig();
  const text = await req.text();
  if (text.length > MAX_BODY) throw tooBig();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new HttpError(400, "The request was not valid JSON.");
  }
  const result = schema.safeParse(json);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new HttpError(422, `This could not be saved. Check ${issue.path.join(" ") || "the form"}: ${issue.message}`);
}

/** Session cookies are sent by the browser on its own, so changes are only accepted from our own pages. */
function checkOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  if (!origin || !siteOrigins().includes(origin)) throw new HttpError(403, "This request did not come from the site.");
}

const reply = (status: number, body: unknown) =>
  Response.json(body ?? null, { status, headers: { "Cache-Control": "private, no-store" } });

/** Wraps a route: checks where the request came from, and turns errors into a `message` the UI can show. */
export function route<C>(handler: (req: Request, ctx: C) => Promise<unknown>, { anyOrigin = false } = {}) {
  return async (req: Request, ctx: C) => {
    // Outside the try block, because this is how Next.js learns not to run the route during a build.
    await connection();
    try {
      if (!anyOrigin) checkOrigin(req);
      const result = await handler(req, ctx);
      return result instanceof Response ? result : reply(200, result);
    } catch (e) {
      if (e instanceof HttpError) return reply(e.status, { message: e.message });
      report("A request failed.", e);
      return reply(500, { message: "Something went wrong on our side. Try again in a moment." });
    }
  };
}

/**
 * The visitor's address. Netlify gives it separately, because visitors can write anything into the header.
 * Vercel replaces the header itself. Elsewhere, the proxy in front of the site must replace the header.
 */
export function clientIp(req: Request) {
  const { Netlify } = globalThis as { Netlify?: { context?: { ip?: string } | null } };
  return Netlify?.context?.ip || (req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "");
}

/** Counts an action and refuses it past `max` in each `seconds` window. */
export async function limit(key: string, max: number, seconds: number, message = "Too many attempts. Wait a while, then try again.") {
  const { limits } = await getDb();
  const window = Math.floor(Date.now() / 1000 / seconds);
  const row = await limits.findOneAndUpdate(
    { _id: `${key}:${window}` },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((window + 1) * seconds * 1000) } },
    { upsert: true, returnDocument: "after" },
  );
  if (row && row.count > max) throw new HttpError(429, message);
}

export const isDuplicate = (e: unknown) => (e as { code?: number })?.code === 11000;
