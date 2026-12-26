import type { Brand, CollectionName, Collections, Database, Message, Platform, Quote, RecordName, Records } from "../types";

export type Scope = "app" | "admin";

/** What each side of the product loads on entry. */
export const scopes: Record<Scope, (keyof Database)[]> = {
  app: ["quotes", "clients", "catalogue", "templates", "team", "notices", "tickets", "announcements", "plans", "brand", "settings", "platform"],
  admin: ["templates", "users", "payments", "reports", "tickets", "audit", "announcements", "plans", "platform", "brand", "metrics"],
};

export interface PublicQuote {
  quote: Quote;
  brand: Brand;
  platform: Pick<Platform, "drawnSignatures" | "clientMessages">;
}

export type ClientResponse =
  | { kind: "viewed" }
  | { kind: "accept"; name: string; mode: "typed" | "drawn"; signature?: string; optionalItemIds: string[] }
  | { kind: "decline"; reason: string }
  | { kind: "message"; text: string }
  | { kind: "report"; reason: string; detail: string };

/** The only contract between the UI and a backend. */
export interface Api {
  load(scope: Scope): Promise<Partial<Database>>;
  save<K extends CollectionName>(collection: K, item: Collections[K]): Promise<void>;
  remove(collection: CollectionName, id: string): Promise<void>;
  saveRecord<K extends RecordName>(name: K, value: Records[K]): Promise<void>;
  /** Client-facing page. No sign-in, so return only what the client may see. */
  publicQuote(id: string): Promise<PublicQuote | null>;
  respond(id: string, response: ClientResponse): Promise<Quote>;
}

export type { Message };
