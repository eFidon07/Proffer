import "server-only";
import { MongoClient, type Binary, type ObjectId } from "mongodb";
import { plans } from "@/lib/content/plans";
import { seedTemplates } from "@/lib/content/templates";
import { currencies } from "@/lib/money";
import type {
  Announcement, AuditEntry, Brand, CatalogueItem, Client, CurrencyCode, Notice, Payment, Plan, PlanId, Platform, Quote, Report, Settings,
  TeamMember, Template, Ticket,
} from "@/lib/types";
import { env } from "./env";
import type { StoreName } from "./storage";

/** Records keep the id the UI gave them, as Mongo's `_id`. */
export type Stored<T extends { id: string }> = Omit<T, "id"> & { _id: string };
type Owned<T extends { id: string }> = Stored<T> & { businessId: string };

export type Role = TeamMember["role"];

export interface Business {
  _id: string;
  brand: Brand;
  /** The settings a whole business shares. Personal ones are on the member. */
  settings: Omit<Settings, "fullName" | "email" | "role" | "notify">;
  suspended: boolean;
  /** Only while a trial or paid time is running. */
  billing?: StoredBilling;
  country: string;
  /** Written by admins. Never shown to the business. */
  staffNote: string;
  createdAt: string;
}

export interface StoredBilling {
  trial: boolean;
  /** What a month cost when it was last paid. */
  price: number;
  /** What was paid for the time between `periodStart` and `paidUntil`. */
  value: number;
  /** The newest payment. */
  reference: string;
  periodStart: string;
  paidUntil: string;
  nextPlan: PlanId | null;
  /** A card Paystack can charge again, with the email it belongs to. */
  card: { code: string; email: string; label: string } | null;
  method: string;
  /** Failed charges since the last payment, and when to try next. */
  attempts: number;
  tryAt: string;
  /** The `paidUntil` that the owner was already told about. */
  noticeFor?: string;
}

/** The id is the Paystack reference. */
export type StoredPayment = Omit<Payment, "id" | "status"> & {
  _id: string;
  businessId: string;
  kind: "checkout" | "renewal";
  /** The full price of a month. `amount` is lower when unused time was taken off. */
  price: number;
  status: Payment["status"] | "pending" | "abandoned";
  /** The newest dispute about it on Paystack. `disputed` is true while it is open. */
  disputeId?: string;
};

export interface Member {
  /** The user's id, so a person belongs to one business. */
  _id: string;
  /** The id the Team screen uses. */
  teamId: string;
  businessId: string;
  access: Role;
  jobTitle: string;
  notify: Settings["notify"];
  removed: boolean;
}

/** An image. The id is its hash. */
export interface StoredFile {
  _id: string;
  type: string;
  createdAt: Date;
  /** Where the image itself is. Missing means here, in `data`. */
  store?: StoreName;
  /** Its name in R2 or Cloudinary. */
  key?: string;
  data?: Binary;
  /** When to see whether anything still uses it. Missing means that something did, and nothing has changed since. */
  check?: Date;
}

export interface StoredInvitation {
  /** SHA-256 of the token in the email, so the database alone cannot be used to accept one. */
  _id: string;
  /** The id the Team or Users screen uses. */
  publicId: string;
  /** Null when an admin invited someone to open their own account. */
  businessId: string | null;
  access: "Editor" | "Viewer" | null;
  email: string;
  name: string;
  business: string;
  country: string;
  plan: PlanId;
  createdAt: string;
  expiresAt: Date;
  claimedAt: string | null;
}

export type StoredQuote = Owned<Quote> & {
  /** Goes up on every write, including client responses. Stops two writes overwriting each other. */
  version: number;
  /** The last person to change the content. */
  editedBy: string;
  sentAt?: string;
  /** The `validUntil` each reminder was sent for, so a new date starts again. */
  reminded?: { sent?: string; expiry?: string; owner?: string };
  /** Taken down by an admin after a report. */
  removed?: boolean;
  /** Kept with a client's signature, in case it is ever questioned. */
  evidence?: { total: number; revision: number; ip: string; userAgent: string };
};

/** Managed by Better Auth. Only the fields used here are listed. */
export interface AuthUser {
  _id: ObjectId;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: Date;
  businessName?: string;
  role?: string;
  suspended?: boolean;
  termsVersion?: string;
  termsAcceptedAt?: Date;
}

function connect() {
  // Each serverless copy of the site has its own connections, and a free Atlas cluster allows 500 in all.
  // A copy is paused between requests, so connections that sat unused are replaced rather than trusted.
  const client = new MongoClient(env.mongoUri(), { appName: "proffer", ignoreUndefined: true, maxPoolSize: 5, maxIdleTimeMS: 5000 });
  // The driver would otherwise use a database called "test" when the address does not name one.
  const db = client.db(client.options.dbName === "test" ? "proffer" : undefined);
  return {
    client,
    db,
    users: db.collection<AuthUser>("user"),
    sessions: db.collection<{ userId: ObjectId; createdAt: Date; updatedAt: Date; ipAddress?: string; userAgent?: string }>("session"),
    /** Better Auth keeps the password hash here. */
    accounts: db.collection<{ userId: ObjectId }>("account"),
    businesses: db.collection<Business>("businesses"),
    members: db.collection<Member>("members"),
    invitations: db.collection<StoredInvitation>("invitations"),
    quotes: db.collection<StoredQuote>("quotes"),
    clients: db.collection<Owned<Client>>("clients"),
    catalogue: db.collection<Owned<CatalogueItem>>("catalogue"),
    /** `businessId` is null for the shared library. */
    templates: db.collection<Stored<Template> & { businessId: string | null }>("templates"),
    notices: db.collection<Stored<Notice> & { userId: string }>("notices"),
    tickets: db.collection<Stored<Ticket> & { userId: string }>("tickets"),
    reports: db.collection<Stored<Report> & { quoteId: string }>("reports"),
    payments: db.collection<StoredPayment>("payments"),
    audit: db.collection<Stored<AuditEntry>>("audit"),
    announcements: db.collection<Stored<Announcement>>("announcements"),
    plans: db.collection<Omit<Plan, "id"> & { _id: PlanId }>("plans"),
    platform: db.collection<Platform & { _id: "platform" }>("platform"),
    files: db.collection<StoredFile>("files"),
    limits: db.collection<{ _id: string; count: number; expiresAt: Date }>("limits"),
    meta: db.collection<{ _id: string; version: number }>("meta"),
  };
}

export type Db = ReturnType<typeof connect>;

/** Raise this when `prepare` changes, so it runs again on the next start. */
const SCHEMA = 5;

/** Creates indexes and first records. Safe to run twice at once. */
async function prepare(d: Db) {
  if ((await d.meta.findOne({ _id: "schema" }))?.version === SCHEMA) return;
  await Promise.all([
    d.quotes.createIndex({ businessId: 1, createdAt: -1 }),
    d.quotes.createIndex({ businessId: 1, number: 1 }, { unique: true, partialFilterExpression: { number: { $gt: "" } } }),
    d.quotes.createIndex({ businessId: 1, updatedAt: -1, _id: -1 }),
    d.quotes.createIndex({ sentAt: 1 }),
    d.quotes.createIndex({ status: 1, validUntil: 1 }),
    d.payments.createIndex({ status: 1, at: -1 }),
    d.payments.createIndex({ businessId: 1 }),
    d.businesses.createIndex({ "billing.paidUntil": 1 }, { sparse: true }),
    d.members.createIndex({ businessId: 1 }),
    d.invitations.createIndex({ businessId: 1 }),
    d.invitations.createIndex({ email: 1 }),
    d.invitations.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    d.clients.createIndex({ businessId: 1 }),
    d.catalogue.createIndex({ businessId: 1 }),
    d.templates.createIndex({ businessId: 1 }),
    d.notices.createIndex({ userId: 1, at: -1 }),
    d.tickets.createIndex({ userId: 1 }),
    d.audit.createIndex({ at: -1 }),
    d.sessions.createIndex({ userId: 1 }),
    d.accounts.createIndex({ userId: 1 }),
    d.files.createIndex({ store: 1 }),
    d.files.createIndex({ check: 1 }, { sparse: true }),
    d.limits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
  const first = <T extends { id: string }>({ id, ...rest }: T) => ({
    updateOne: { filter: { _id: id }, update: { $setOnInsert: rest }, upsert: true },
  });
  // The starting records go in once. After that, admins own them, so a deleted template stays deleted.
  if (!(await d.platform.findOne({ _id: "platform" }))) {
    await Promise.all([
      d.templates.bulkWrite(seedTemplates().map((t) => first({ ...t, uses: 0, businessId: null })) as never),
      d.plans.bulkWrite(plans.map(first) as never),
    ]);
    await d.platform.updateOne(
      { _id: "platform" },
      {
        $setOnInsert: {
          signupsOpen: true, maintenance: false, requireEmailVerification: true, drawnSignatures: true, whatsappSharing: true,
          clientMessages: true, trialDays: 0, currencies: Object.keys(currencies) as CurrencyCode[],
        },
      },
      { upsert: true },
    );
  }
  await d.meta.updateOne({ _id: "schema" }, { $set: { version: SCHEMA } }, { upsert: true });
}

// Kept on `globalThis` so that hot reloads in development reuse one connection.
const cache = globalThis as unknown as { profferDb?: Db; profferReady?: Promise<void> };

/** Without waiting for `prepare`. For Better Auth, which needs the database when it is created. */
export const connection = () => (cache.profferDb ??= connect());

export async function getDb() {
  const d = connection();
  cache.profferReady ??= prepare(d).catch((e: unknown) => {
    cache.profferReady = undefined;
    throw e;
  });
  await cache.profferReady;
  return d;
}

export const withId = <T extends { _id: string }>({ _id, ...rest }: T) => ({ id: _id as T["_id"], ...rest });
