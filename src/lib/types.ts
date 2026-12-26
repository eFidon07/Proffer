/**
 * The shapes that the UI and the API share. `src/server/schemas.ts` checks requests against them.
 */

export type QuoteStatus = "draft" | "sent" | "viewed" | "accepted" | "declined" | "expired";

export type LayoutId = "letterhead" | "band" | "split" | "ledger" | "statement";
export type FontId = "baskerville" | "dm-sans" | "lora" | "work-sans" | "archivo" | "source-serif";
export type TableStyle = "ruled" | "striped" | "boxed" | "plain";
export type Density = "compact" | "regular" | "roomy";
export type Paper = "white" | "ivory" | "mist";
export type CurrencyCode = "NGN" | "USD" | "GBP" | "EUR" | "GHS" | "KES" | "ZAR";

export interface Design {
  layout: LayoutId;
  accent: string;
  headingFont: FontId;
  bodyFont: FontId;
  table: TableStyle;
  density: Density;
  paper: Paper;
  cover: boolean;
  showQuantity: boolean;
  showItemNotes: boolean;
}

export interface LineItem {
  id: string;
  name: string;
  description: string;
  qty: number;
  unit: string;
  price: number;
  /** Optional items are offered to the client, who can add or remove them. */
  optional: boolean;
  selected: boolean;
}

export type BlockType =
  | "text"
  | "items"
  | "totals"
  | "timeline"
  | "payment"
  | "image"
  | "signature"
  | "pagebreak";

export interface Block {
  id: string;
  type: BlockType;
  title: string;
  hidden: boolean;
  body?: string;
  rows?: { id: string; label: string; detail: string }[];
  milestones?: { id: string; label: string; percent: number }[];
  src?: string;
}

/** Everything a quotation and a template have in common. */
export interface QuoteContent {
  title: string;
  currency: CurrencyCode;
  taxLabel: string;
  taxRate: number;
  discount: { type: "percent" | "amount"; value: number };
  items: LineItem[];
  blocks: Block[];
  design: Design;
}

export interface Party {
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
}

export type ActivityKind = "created" | "edited" | "sent" | "viewed" | "accepted" | "declined" | "message" | "reminder";

export interface Activity {
  id: string;
  kind: ActivityKind;
  text: string;
  at: string;
}

export interface Message {
  id: string;
  from: "client" | "business";
  author: string;
  text: string;
  at: string;
}

export interface Acceptance {
  name: string;
  at: string;
  /** "manual" means the business recorded it, for example after a phone call. The client did not sign. */
  mode: "typed" | "drawn" | "manual";
  /** Data URL when the signature was drawn. */
  signature?: string;
}

export interface Quote extends QuoteContent {
  id: string;
  number: string;
  clientId: string;
  client: Party;
  status: QuoteStatus;
  issueDate: string;
  validUntil: string;
  templateId?: string;
  views: number;
  activity: Activity[];
  messages: Message[];
  acceptance?: Acceptance;
  declineReason?: string;
  /** The business details as they were when this was sent, so later Brand kit edits do not change it. */
  brand?: Brand;
  /** Goes up each time something the client can see changes. An acceptance must name the revision it is for. */
  revision: number;
  internalNote: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Client extends Party {
  id: string;
  note: string;
  createdAt: string;
}

export interface CatalogueItem {
  id: string;
  name: string;
  description: string;
  category: string;
  unit: string;
  price: number;
  /** What the price is in. It stays the same when the default currency changes. */
  currency: CurrencyCode;
}

export interface Brand {
  businessName: string;
  tagline: string;
  logo: string | null;
  email: string;
  phone: string;
  address: string;
  website: string;
  taxId: string;
  accent: string;
  headingFont: FontId;
  bodyFont: FontId;
  bankDetails: string;
  defaultTerms: string;
  footerNote: string;
}

export type PlanId = "free" | "pro" | "business";

export interface Template extends QuoteContent {
  id: string;
  name: string;
  industry: string;
  description: string;
  sampleBrand: Brand;
  sampleClient: Party;
  tier: "free" | "pro";
  featured: boolean;
  published: boolean;
  uses: number;
  /** True for templates a user saved for themselves. */
  own: boolean;
  updatedAt: string;
}

export interface Settings {
  fullName: string;
  email: string;
  role: string;
  currency: CurrencyCode;
  taxLabel: string;
  taxRate: number;
  validityDays: number;
  numberPrefix: string;
  nextNumber: number;
  plan: PlanId;
  notify: { viewed: boolean; accepted: boolean; message: boolean; expiring: boolean; product: boolean };
  reminders: { enabled: boolean; afterDays: number; beforeExpiryDays: number };
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: "Owner" | "Editor" | "Viewer";
  status: "active" | "invited";
}

export interface Notice {
  id: string;
  text: string;
  href: string;
  at: string;
  read: boolean;
}

export interface Ticket {
  id: string;
  subject: string;
  userName: string;
  userEmail: string;
  category: "Billing" | "Bug" | "Question" | "Feature request";
  priority: "low" | "normal" | "urgent";
  status: "open" | "waiting" | "resolved";
  messages: { id: string; from: "user" | "admin"; author: string; text: string; at: string }[];
  createdAt: string;
}

/* Admin */

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  business: string;
  country: string;
  plan: PlanId;
  status: "active" | "suspended" | "invited";
  quotes: number;
  joinedAt: string;
  lastSeenAt: string;
  note: string;
}

export interface Payment {
  id: string;
  userName: string;
  plan: PlanId;
  amount: number;
  method: string;
  status: "paid" | "failed" | "refunding" | "refunded";
  at: string;
  /** The customer has asked their bank for the money back, and it is not settled yet. */
  disputed?: boolean;
}

/** What an owner sees about their paid plan or trial. Null on Free, and when an admin gave the plan away. */
export interface Billing {
  trial: boolean;
  /** What a month cost when it was last paid. */
  price: number;
  paidUntil: string;
  /** The plan that follows when the paid time ends, if it is a different one. */
  nextPlan: PlanId | null;
  /** The card that renews the plan, such as "Visa ending 4081". Null when it does not renew by itself. */
  card: string | null;
  method: string;
  /** The last charge failed, and will be tried again. */
  pastDue: boolean;
}

export interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  area: "Users" | "Templates" | "Billing" | "Moderation" | "Settings" | "Support";
  at: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: "everyone" | PlanId;
  tone: "info" | "warning";
  live: boolean;
  createdAt: string;
}

export interface Plan {
  id: PlanId;
  name: string;
  price: number;
  blurb: string;
  quotesPerMonth: number | null;
  seats: number;
  features: string[];
}

export interface Report {
  id: string;
  quoteNumber: string;
  business: string;
  ownerEmail: string;
  reason: string;
  detail: string;
  reportedBy: string;
  status: "open" | "cleared" | "removed";
  at: string;
}

export interface Platform {
  signupsOpen: boolean;
  maintenance: boolean;
  requireEmailVerification: boolean;
  drawnSignatures: boolean;
  whatsappSharing: boolean;
  clientMessages: boolean;
  trialDays: number;
  currencies: CurrencyCode[];
}

export interface Metrics {
  totalUsers: number;
  /** The next three cover the last 30 days. */
  newUsers: number;
  quotesSent: number;
  revenue: number;
  weekly: { label: string; signups: number; quotes: number }[];
}

/** The person who is signed in. */
export interface Me {
  name: string;
  /** Works for the platform, so may open the admin console. */
  admin: boolean;
  /** What they may do in their business. */
  access: TeamMember["role"];
}

/** Lists the backend serves, one endpoint each. */
export interface Collections {
  quotes: Quote;
  clients: Client;
  catalogue: CatalogueItem;
  templates: Template;
  team: TeamMember;
  notices: Notice;
  tickets: Ticket;
  users: AdminUser;
  payments: Payment;
  audit: AuditEntry;
  announcements: Announcement;
  plans: Plan;
  reports: Report;
}

/** Single records, one endpoint each. */
export interface Records {
  brand: Brand;
  settings: Settings;
  platform: Platform;
  metrics: Metrics;
}

export type CollectionName = keyof Collections;
export type RecordName = keyof Records;
export type Database = { [K in CollectionName]: Collections[K][] } & Records & { me: Me; billing: Billing | null };
