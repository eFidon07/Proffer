import type { Billing, Brand, CollectionName, Collections, Database, PlanId, Platform, Quote, RecordName, Records } from "../types";

export type Scope = "app" | "admin";

/** What each side of the product loads on entry. */
export const scopes: Record<Scope, (keyof Database)[]> = {
  app: ["quotes", "clients", "catalogue", "templates", "team", "notices", "tickets", "announcements", "plans", "brand", "settings", "platform", "me", "billing"],
  admin: ["templates", "users", "payments", "reports", "tickets", "audit", "announcements", "plans", "platform", "metrics", "me"],
};

/** Quotations arrive newest first, in parts, so that a business with thousands of them can still open the app. */
export interface QuotesPart {
  quotes: Quote[];
  /** Pass this to `olderQuotes` for the next part. Null when there are no more. */
  older: string | null;
}
export type Loaded = Partial<Database> & Partial<Pick<QuotesPart, "older">>;

export interface PublicQuote {
  quote: Quote;
  brand: Brand;
  platform: Pick<Platform, "drawnSignatures" | "clientMessages">;
}

export type ClientResponse =
  | { kind: "viewed" }
  | { kind: "accept"; name: string; mode: "typed" | "drawn"; signature?: string; optionalItemIds: string[];
      /** What the client had on screen. Answer 409 if the quotation has changed since. */
      revision: number; total: number }
  | { kind: "decline"; reason: string }
  | { kind: "message"; text: string }
  | { kind: "report"; reason: string; detail: string };

export interface SendInput {
  to: string;
  subject: string;
  message: string;
  /** A new date, when the quotation had expired. */
  validUntil?: string;
}

export interface PlanState {
  plan: PlanId;
  billing: Billing | null;
}
export type PaymentResult = PlanState & { status: "paid" | "pending" | "failed" };

/** The only contract between the UI and a backend. */
export interface Api {
  load(scope: Scope): Promise<Loaded>;
  olderQuotes(after: string): Promise<QuotesPart>;
  /** Resolves to the stored version if the backend changed anything, such as the quotation number. */
  save<K extends CollectionName>(collection: K, item: Collections[K]): Promise<Collections[K] | void>;
  remove(collection: CollectionName, id: string): Promise<void>;
  saveRecord<K extends RecordName>(name: K, value: Records[K]): Promise<Records[K] | void>;
  /** Emails a quotation to a client and marks it as sent. */
  emailQuote(id: string, input: SendInput): Promise<Quote>;
  /** Returns the address of the payment page for a month of this plan. */
  startCheckout(plan: PlanId): Promise<{ url: string }>;
  /** Moves to a smaller plan when the paid time ends. Pass the current plan to take that back. */
  changePlan(plan: PlanId): Promise<PlanState>;
  /** Finds out how a payment went, after the person comes back from the payment page. */
  confirmPayment(reference: string): Promise<PaymentResult>;
  /** Everything stored about a person, as a file. Admins can ask for someone else's. */
  exportData(userId?: string): Promise<Blob>;
  /** Client-facing page. No sign-in, so return only what the client may see. */
  publicQuote(id: string): Promise<PublicQuote | null>;
  respond(id: string, response: ClientResponse): Promise<Quote>;
}
