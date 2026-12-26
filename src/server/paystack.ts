import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";
import { HttpError } from "./http";

/** Paystack said no. When there was no answer at all, `refused` is false and the outcome is unknown. */
export class PaystackError extends Error {
  constructor(message: string, public refused: boolean, public status = 0) {
    super(message);
  }
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const key = env.paystackKey();
  if (!key) throw new HttpError(503, "Payments are not set up yet.");
  let res: Response;
  let json: { status?: boolean; message?: string; data?: T } | null;
  try {
    res = await fetch(env.paystackUrl() + path, {
      method,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    json = await res.json();
  } catch (e) {
    throw new PaystackError(`Paystack did not answer: ${(e as Error).message}`, false);
  }
  if (res.ok && json?.status && json.data) return json.data;
  throw new PaystackError(json?.message ?? `Paystack answered ${res.status}`, res.status >= 400 && res.status < 500, res.status);
}

export interface Transaction {
  status: string;
  reference: string;
  /** In kobo. */
  amount: number;
  currency: string;
  channel?: string;
  gateway_response?: string;
  paid_at?: string;
  authorization?: { authorization_code?: string; reusable?: boolean; brand?: string; last4?: string; bank?: string } | null;
  customer?: { email?: string };
  /** Set when the bank wants the customer to approve a charge. */
  paused?: boolean;
  authorization_url?: string;
}

/** Paystack counts in kobo. */
export const kobo = (naira: number) => Math.round(naira * 100);

/** Opens a checkout page and returns its address. */
export const initialize = (x: { email: string; amount: number; reference: string; callback: string }) =>
  call<{ authorization_url: string }>("POST", "/transaction/initialize", {
    email: x.email, amount: kobo(x.amount), currency: "NGN", reference: x.reference, callback_url: x.callback,
  });

/** What really happened to a payment. Null when Paystack has never heard of it. */
export async function verify(reference: string): Promise<Transaction | null> {
  try {
    return await call<Transaction>("GET", `/transaction/verify/${encodeURIComponent(reference)}`);
  } catch (e) {
    if (e instanceof PaystackError && (e.status === 404 || (e.status === 400 && /not found/i.test(e.message)))) return null;
    throw e;
  }
}

/** Charges a saved card. Paystack accepts it only with the email it was first used with. */
export const chargeCard = (x: { code: string; email: string; amount: number; reference: string }) =>
  call<Transaction>("POST", "/transaction/charge_authorization", {
    authorization_code: x.code, email: x.email, amount: kobo(x.amount), currency: "NGN", reference: x.reference,
  });

/** Returns the full amount. */
export const refund = (reference: string) => call<{ status: string }>("POST", "/refund", { transaction: reference });

const TOLERANCE = 300;

/**
 * Checks `Paystack-Signature: t=<seconds>,v1=<key id>:<hex>`. There are two `v1` parts while the signing
 * secret is being replaced. The signature covers the time and the exact body, so read the body as text.
 */
export function isFromPaystack(header: string | null, body: string) {
  const secret = env.paystackWebhookSecret();
  if (!secret || !header) return false;
  const parts = header.split(",").map((p) => p.trim());
  const t = parts.find((p) => p.startsWith("t="))?.slice(2) ?? "";
  if (!/^\d+$/.test(t) || Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCE) return false;
  const expected = createHmac("sha512", secret).update(`${t}.${body}`).digest();
  return parts.some((p) => {
    if (!p.startsWith("v1=")) return false;
    const given = Buffer.from(p.slice(p.lastIndexOf(":") + 1), "hex");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
