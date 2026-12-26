import { isLeaving } from "../leaving";
import type { Api } from "./types";

/** Talks to the backend in `src/app/api`. Used when NEXT_PUBLIC_API_URL is set, normally to `/api`. */
const base = process.env.NEXT_PUBLIC_API_URL ?? "";

async function call(path: string, init?: RequestInit) {
  const res = await fetch(base + path, {
    // Lets a last save finish after the tab closes. Browsers refuse this for bodies over 64 KB.
    keepalive: isLeaving() && typeof init?.body === "string" && init.body.length < 20_000,
    credentials: "include", // sends the session cookie
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    throw Object.assign(new Error(body?.message ?? `The server returned an error (${res.status}).`), { status: res.status });
  }
  return res;
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const text = await (await call(path, init)).text();
  return (text ? (JSON.parse(text) ?? undefined) : undefined) as T;
}

const asDataUrl = (file: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(file);
  });

const id = encodeURIComponent;
const send = <T>(method: string, path: string, body?: unknown) =>
  request<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export const httpApi: Api = {
  async load(scope) {
    try {
      return await request(`/data?scope=${scope}`);
    } catch (e) {
      const { status } = e as { status?: number };
      const { pathname, search } = window.location;
      // The session ended, or this person is not an admin. Wait there while the browser moves on.
      if (status === 401) window.location.replace(`${scope === "admin" ? "/admin-login" : "/login"}?next=${id(pathname + search)}`);
      else if (status === 403 && scope === "admin") window.location.replace("/dashboard");
      else throw e;
      return new Promise(() => undefined);
    }
  },
  olderQuotes: (after) => request(`/quotes?after=${id(after)}`),
  // PUT creates or replaces, because the UI generates ids for new records.
  save: (collection, item) => send("PUT", `/data/${collection}/${id(item.id)}`, item),
  remove: (collection, itemId) => send("DELETE", `/data/${collection}/${id(itemId)}`),
  saveRecord: (name, value) => send("PUT", `/data/${name}`, value),
  emailQuote: (quoteId, input) => send("POST", `/quotes/${id(quoteId)}/send`, input),
  startCheckout: (plan) => send("POST", "/billing/checkout", { plan }),
  changePlan: (plan) => send("POST", "/billing/plan", { plan }),
  confirmPayment: (reference) => send("POST", "/billing/confirm", { reference }),
  async exportData(userId) {
    const text = await (await call(userId ? `/admin/users/${id(userId)}/export` : "/account/export")).text();
    let data: { images: string[] };
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("The file arrived incomplete. Try again, or contact support.");
    }
    // Images are put inside the file, because their addresses stop working when the account is deleted.
    const images: Record<string, string> = {};
    for (const url of data.images) {
      const res = await fetch(url);
      if (res.ok) images[url] = await asDataUrl(await res.blob());
      else if (res.status !== 404) throw new Error("Some images could not be added. Try again.");
    }
    return new Blob([JSON.stringify({ ...data, images }, null, 2)], { type: "application/json" });
  },
  async publicQuote(quoteId) {
    try {
      return await request(`/public/quotes/${id(quoteId)}`);
    } catch (e) {
      if ((e as { status?: number }).status === 404) return null;
      throw e;
    }
  },
  respond: (quoteId, response) => send("POST", `/public/quotes/${id(quoteId)}/responses`, response),
};
