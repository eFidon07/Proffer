import "server-only";
import { z } from "zod";
import type {
  AdminUser, Announcement, Brand, CatalogueItem, Client, Design, Party, Plan, Platform, Quote, QuoteContent, Report, Settings, TeamMember,
  Template, Ticket,
} from "@/lib/types";
import type { ClientResponse } from "@/lib/api/types";
import { dataUrl, fileUrl } from "./files";

/**
 * What each request may contain. Unknown fields are dropped. The editor saves while people type, so
 * text may be empty, but nothing may be longer or stranger than the screens allow.
 */
const text = (max: number) => z.string().max(max);
const line = text(300);
const long = text(20_000);
const amount = z.number().min(-1e12).max(1e12);
const percent = z.number().min(0).max(100);
const count = z.number().int().min(0).max(1e9);
const day = z.iso.date();
const time = z.iso.datetime();
/** Colours are written into a <style> tag, so only real hex colours may pass. */
const color = z.string().regex(/^#[0-9a-f]{6}$/i, "use a colour such as #0e5f56");
const image = z.string().max(4_000_000).refine((v) => dataUrl.test(v) || fileUrl.test(v), "use a PNG, JPG or WebP image");
const anyId = z.string().min(1).max(80);
/** Ids of new records must have the 130 random bits that `uid()` gives them. */
export const newId = /^[a-z]{1,4}_[a-z2-9]{26}$/;

const currency = z.enum(["NGN", "USD", "GBP", "EUR", "GHS", "KES", "ZAR"]);
const font = z.enum(["baskerville", "dm-sans", "lora", "work-sans", "archivo", "source-serif"]);
const plan = z.enum(["free", "pro", "business"]);

const design: z.ZodType<Design> = z.object({
  layout: z.enum(["letterhead", "band", "split", "ledger", "statement"]),
  accent: color,
  headingFont: font,
  bodyFont: font,
  table: z.enum(["ruled", "striped", "boxed", "plain"]),
  density: z.enum(["compact", "regular", "roomy"]),
  paper: z.enum(["white", "ivory", "mist"]),
  cover: z.boolean(),
  showQuantity: z.boolean(),
  showItemNotes: z.boolean(),
});

const party = z.object({ name: line, company: line, email: line, phone: line, address: text(1000) }) satisfies z.ZodType<Party>;

export const brand = z.object({
  businessName: line, tagline: line, logo: image.nullable(), email: line, phone: line, address: text(1000), website: line, taxId: line,
  accent: color, headingFont: font, bodyFont: font, bankDetails: text(2000), defaultTerms: long, footerNote: text(1000),
}) satisfies z.ZodType<Brand>;

const content = z.object({
  title: line,
  currency,
  taxLabel: line,
  taxRate: percent,
  discount: z.object({ type: z.enum(["percent", "amount"]), value: z.number().min(0).max(1e12) }),
  items: z.array(z.object({
    id: anyId, name: line, description: text(5000), qty: amount, unit: text(60), price: amount, optional: z.boolean(), selected: z.boolean(),
  })).max(500),
  blocks: z.array(z.object({
    id: anyId,
    type: z.enum(["text", "items", "totals", "timeline", "payment", "image", "signature", "pagebreak"]),
    title: line,
    hidden: z.boolean(),
    body: long.optional(),
    rows: z.array(z.object({ id: anyId, label: line, detail: text(2000) })).max(200).optional(),
    milestones: z.array(z.object({ id: anyId, label: line, percent })).max(100).optional(),
    src: z.union([image, z.literal("")]).optional(),
  })).max(200),
  design,
}) satisfies z.ZodType<QuoteContent>;

const activity = z.object({
  id: anyId, kind: z.enum(["created", "edited", "sent", "viewed", "accepted", "declined", "message", "reminder"]), text: line, at: time,
});
const messageText = z.string().trim().min(1, "write a message first").max(5000);

/** The parts of a quotation its business may edit. */
export const editable = content.extend({
  number: text(60), issueDate: day, validUntil: day, clientId: text(80), client: party, internalNote: long,
});

/** What the UI sends when it saves a quotation. The server decides which of the rest to believe. */
export const quote = editable.extend({
  id: anyId,
  status: z.enum(["draft", "sent", "viewed", "accepted", "declined", "expired"]),
  templateId: anyId.optional(),
  activity: z.array(activity).max(5000),
  messages: z.array(z.object({ id: anyId, from: z.enum(["client", "business"]), author: line, text: text(5000), at: time })).max(5000),
  brand: brand.optional(),
  revision: count,
  archived: z.boolean(),
});
export type QuoteInput = z.infer<typeof quote>;

export const sendInput = z.object({
  to: z.email("enter a valid email address").max(320),
  subject: z.string().trim().min(1).max(300).regex(/^[^\r\n]*$/),
  message: messageText,
  validUntil: day.optional(),
});

export const template = content.extend({
  id: anyId, name: line, industry: line, description: text(1000), sampleBrand: brand, sampleClient: party, tier: z.enum(["free", "pro"]),
  featured: z.boolean(), published: z.boolean(), uses: count, own: z.boolean(), updatedAt: time,
}) satisfies z.ZodType<Template>;

export const client = party.extend({ id: anyId, note: long, createdAt: time }) satisfies z.ZodType<Client>;

export const catalogueItem = z.object({
  id: anyId, name: line, description: text(5000), category: line, unit: text(60), price: amount, currency,
}) satisfies z.ZodType<CatalogueItem>;

const email = z.string().trim().toLowerCase().pipe(z.email("enter a valid email address").max(320));

export const settings = z.object({
  fullName: z.string().trim().min(1, "enter your name").max(200),
  email,
  role: line,
  currency,
  taxLabel: line,
  taxRate: percent,
  validityDays: z.number().int().min(1).max(3650),
  numberPrefix: text(30),
  nextNumber: z.number().int().min(1).max(1e12),
  plan,
  notify: z.object({ viewed: z.boolean(), accepted: z.boolean(), message: z.boolean(), expiring: z.boolean(), product: z.boolean() }),
  reminders: z.object({ enabled: z.boolean(), afterDays: count, beforeExpiryDays: count }),
}) satisfies z.ZodType<Settings>;

export const teamMember = z.object({
  id: anyId, name: line, email, role: z.enum(["Owner", "Editor", "Viewer"]), status: z.enum(["active", "invited"]),
}) satisfies z.ZodType<TeamMember>;

export const notice = z.object({ read: z.boolean() });

export const ticket = z.object({
  id: anyId,
  subject: z.string().trim().min(1).max(300),
  userName: line,
  userEmail: line,
  category: z.enum(["Billing", "Bug", "Question", "Feature request"]),
  priority: z.enum(["low", "normal", "urgent"]),
  status: z.enum(["open", "waiting", "resolved"]),
  messages: z.array(z.object({ id: anyId, from: z.enum(["user", "admin"]), author: line, text: messageText, at: time })).min(1).max(1000),
  createdAt: time,
}) satisfies z.ZodType<Ticket>;

export const adminUser = z.object({
  id: anyId, name: line, email, business: line, country: line, plan, status: z.enum(["active", "suspended", "invited"]), quotes: count,
  joinedAt: time, lastSeenAt: time, note: long,
}) satisfies z.ZodType<AdminUser>;

export const report = z.object({ status: z.enum(["open", "cleared", "removed"]) }) satisfies z.ZodType<Pick<Report, "status">>;

export const announcement = z.object({
  id: anyId, title: line, body: text(2000), audience: z.enum(["everyone", "free", "pro", "business"]), tone: z.enum(["info", "warning"]),
  live: z.boolean(), createdAt: time,
}) satisfies z.ZodType<Announcement>;

export const passwordOnly = z.object({ password: text(200) });
export const planChoice = z.object({ plan });
export const paymentReference = z.object({ reference: z.string().regex(/^PF-[0-9a-f]{24}$/) });
export const refundRequest = z.object({ status: z.literal("refunding") });

export const planInput = z.object({
  id: plan, name: line, price: z.number().min(0).max(1e9), blurb: line, quotesPerMonth: count.nullable(), seats: z.number().int().min(1).max(10_000),
  features: z.array(line).max(50),
}).refine((p) => (p.id === "free" ? p.price === 0 : p.price >= 100), {
  path: ["price"], message: "Free costs nothing, and paid plans cost at least ₦100",
}) satisfies z.ZodType<Plan>;

export const platform = z.object({
  signupsOpen: z.boolean(), maintenance: z.boolean(), requireEmailVerification: z.boolean(), drawnSignatures: z.boolean(),
  whatsappSharing: z.boolean(), clientMessages: z.boolean(), trialDays: count, currencies: z.array(currency).min(1),
}) satisfies z.ZodType<Platform>;

/** The client page has no sign-in, so this is the strictest one. */
export const response: z.ZodType<ClientResponse> = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("viewed") }),
  z.object({
    kind: z.literal("accept"),
    name: z.string().trim().min(1, "enter your full name").max(200),
    mode: z.enum(["typed", "drawn"]),
    signature: z.string().max(500_000).regex(dataUrl).optional(),
    optionalItemIds: z.array(anyId).max(500),
    revision: count,
    total: amount,
  }),
  z.object({ kind: z.literal("decline"), reason: text(5000) }),
  z.object({ kind: z.literal("message"), text: messageText }),
  z.object({ kind: z.literal("report"), reason: line, detail: text(5000) }),
]);

export const signIn = z.object({ email: text(320), password: text(200) });
export const accept = z.object({ name: z.string().trim().min(1, "enter your name").max(200), password: text(200) });

/** Reads stored content the same way requests are read, so the two can be compared. */
export const asEditable = (q: Quote | object) => editable.parse(q);
