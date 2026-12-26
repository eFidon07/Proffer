import { isLeaving } from "../leaving";
import type { CollectionName, Database, RecordName } from "../types";
import { scopes, type Api } from "./types";

/**
 * Adapter for a real backend. It is used as soon as NEXT_PUBLIC_API_URL is set.
 * Adjust the paths below to match your routes. If your field names differ from
 * `src/lib/types.ts`, convert them here so the rest of the UI stays untouched.
 */
const base = process.env.NEXT_PUBLIC_API_URL ?? "";

const paths: Record<CollectionName | RecordName, string> = {
  quotes: "/quotations",
  clients: "/clients",
  catalogue: "/catalogue-items",
  templates: "/templates",
  team: "/team-members",
  notices: "/notifications",
  tickets: "/tickets",
  users: "/admin/users",
  payments: "/admin/payments",
  audit: "/admin/audit-log",
  announcements: "/announcements",
  plans: "/plans",
  reports: "/admin/reports",
  brand: "/brand",
  settings: "/settings",
  platform: "/platform-settings",
  metrics: "/admin/metrics",
};

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(base + path, {
    // Lets a last save finish after the tab closes. Browsers refuse this for bodies over 64 KB.
    keepalive: isLeaving() && typeof init?.body === "string" && init.body.length < 20_000,
    credentials: "include", // sends the session cookie; swap for an Authorization header if you use tokens
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    throw Object.assign(new Error(body?.message ?? `The server returned an error (${res.status}).`), { status: res.status });
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

const id = encodeURIComponent;

export const httpApi: Api = {
  async load(scope) {
    const entries = await Promise.all(scopes[scope].map(async (k) => [k, await request(paths[k])] as const));
    return Object.fromEntries(entries) as Partial<Database>;
  },
  // PUT creates or replaces, because the UI generates ids for new records.
  save: (collection, item) => request(`${paths[collection]}/${id(item.id)}`, { method: "PUT", body: JSON.stringify(item) }),
  remove: (collection, itemId) => request(`${paths[collection]}/${id(itemId)}`, { method: "DELETE" }),
  saveRecord: (name, value) => request(paths[name], { method: "PUT", body: JSON.stringify(value) }),
  async publicQuote(quoteId) {
    try {
      return await request(`/public/quotations/${id(quoteId)}`);
    } catch (e) {
      if ((e as { status?: number }).status === 404) return null;
      throw e;
    }
  },
  respond: (quoteId, response) =>
    request(`/public/quotations/${id(quoteId)}/responses`, { method: "POST", body: JSON.stringify(response) }),
};
