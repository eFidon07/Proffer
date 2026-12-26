import type { Activity, CollectionName, Database, Quote, RecordName, Template } from "../types";
import { seedDatabase } from "../mock/seed";
import { now, stampFromNow } from "../dates";
import { uid } from "../utils";
import { statusOf, totals } from "../money";
import { describeChange } from "../audit";
import { sendProblems } from "../send-check";
import { scopes, type Api } from "./types";

/** A pretend backend kept in localStorage, so the whole UI can be used before integration. */
const KEY = "proffer-demo-v5";
const OLD_KEYS = ["proffer-demo-v1", "proffer-demo-v2", "proffer-demo-v3", "proffer-demo-v4"];
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

let memory: Database | null = null;

function read(): Database {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Database;
  } catch {
    /* storage blocked: fall through to memory */
  }
  if (!memory) {
    memory = seedDatabase();
    try {
      OLD_KEYS.forEach((k) => localStorage.removeItem(k));
    } catch {
      /* storage blocked */
    }
    write(memory);
  }
  return memory;
}

function write(db: Database) {
  memory = db;
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch (e) {
    if (e instanceof DOMException && e.name === "QuotaExceededError")
      throw new Error("The demo storage is full. Use smaller images or reset the demo data.");
  }
}

export function resetDemo() {
  memory = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing stored */
  }
}

/** Records admin changes, as the real backend does. */
function log(db: Database, name: CollectionName | RecordName, before: unknown, after: unknown) {
  const adminOnly = ["users", "payments", "reports", "announcements", "plans", "platform"].includes(name);
  const template = (before ?? after) as Partial<Template>;
  if (!adminOnly && name !== "tickets" && !(name === "templates" && !template.own)) return;
  const entry = describeChange(name, before, after);
  if (entry) db.audit.unshift({ id: uid("au"), actor: db.me.name, ...entry, at: now() });
}

function checkReady(q: Quote) {
  const [problem] = sendProblems(q);
  if (problem) throw new Error(problem);
}

export const mockApi: Api = {
  async load(scope) {
    await wait();
    const db = read();
    return Object.fromEntries(scopes[scope].map((k) => [k, db[k]])) as Partial<Database>;
  },

  // The demo holds few enough to send them all at once.
  olderQuotes: async () => ({ quotes: [], older: null }),

  async save(collection, item) {
    const db = read();
    const list = db[collection] as { id: string }[];
    const at = list.findIndex((x) => x.id === item.id);
    if (collection === "quotes" && (item as Quote).status === "sent" && (list[at] as Quote | undefined)?.status === "draft") checkReady(item as Quote);
    log(db, collection, list[at], item);
    // The demo refunds straight away.
    if (collection === "payments") item = { ...item, status: "refunded" };
    if (at >= 0) list[at] = item;
    else if (collection === "quotes") {
      const s = db.settings;
      list.unshift({ ...(item as Quote), number: `${s.numberPrefix}${s.nextNumber++}` } as Quote);
    } else list.unshift(item);
    const stored = structuredClone(list.find((x) => x.id === item.id)) as typeof item;
    write(db);
    await wait(150);
    return stored;
  },

  async remove(collection, id) {
    const db = read();
    const list = db[collection] as { id: string }[];
    const at = list.findIndex((x) => x.id === id);
    if (collection === "quotes" && db.quotes[at]?.status === "accepted")
      throw new Error("Accepted quotations are kept as a record. Archive it instead.");
    if (at >= 0) log(db, collection, list.splice(at, 1)[0], undefined);
    write(db);
    await wait(150);
  },

  async saveRecord(name, value) {
    const db = read();
    log(db, name, db[name], value);
    Object.assign(db, { [name]: value });
    write(db);
    await wait(150);
  },

  async emailQuote(id, { to, validUntil }) {
    await wait(300);
    const db = read();
    const q = db.quotes.find((x) => x.id === id);
    if (!q) throw new Error("This quotation no longer exists.");
    checkReady(q);
    const first = q.status === "draft" || !!validUntil;
    if (first) q.status = "sent";
    if (validUntil) Object.assign(q, { validUntil, revision: q.revision + 1 });
    q.brand ??= db.brand;
    q.activity.unshift({ id: uid("ac"), kind: first ? "sent" : "reminder", text: `Sent to ${to}`, at: now() });
    q.updatedAt = now();
    write(db);
    return structuredClone(q);
  },

  // The demo skips the payment page and pays at once.
  async startCheckout(plan) {
    const db = read();
    const { price } = db.plans.find((p) => p.id === plan)!;
    db.settings.plan = plan;
    db.billing = { trial: false, price, paidUntil: stampFromNow(30), nextPlan: null, card: "Visa ending 4081", method: "Visa ending 4081", pastDue: false };
    db.payments.unshift({ id: `PF-${uid("").slice(1, 11)}`, userName: db.me.name, plan, amount: price, method: "Visa ending 4081", status: "paid", at: now() });
    write(db);
    await wait();
    return { url: "/settings?tab=plan&payment=demo" };
  },

  async changePlan(plan) {
    const db = read();
    if (!db.billing) throw new Error("There is no paid plan to change.");
    db.billing.nextPlan = plan === db.settings.plan ? null : plan;
    write(db);
    await wait(150);
    return { plan: db.settings.plan, billing: { ...db.billing } };
  },

  async confirmPayment() {
    const db = read();
    await wait();
    return { status: "paid", plan: db.settings.plan, billing: db.billing };
  },

  async exportData(userId) {
    await wait();
    const db = read();
    const own = Object.fromEntries((["settings", "brand", "quotes", "clients", "catalogue", "notices", "tickets"] as const).map((k) => [k, db[k]]));
    return new Blob([JSON.stringify(userId ? db.users.find((u) => u.id === userId) : own, null, 2)], { type: "application/json" });
  },

  async publicQuote(id) {
    await wait();
    const db = read();
    const quote = db.quotes.find((q) => q.id === id);
    if (!quote) return null;
    return { quote: { ...quote, internalNote: "" }, brand: quote.brand ?? db.brand, platform: db.platform };
  },

  async respond(id, r) {
    await wait(300);
    const db = read();
    const q = db.quotes.find((x) => x.id === id);
    if (!q) throw new Error("This quotation is no longer available.");
    const who = q.client.name || q.client.company || "The client";
    const log = (kind: Activity["kind"], text: string) => {
      q.activity.unshift({ id: uid("ac"), kind, text, at: now() });
      q.updatedAt = now();
    };
    const notify = (text: string) =>
      db.notices.unshift({ id: uid("no"), text, href: `/quotes/${q.id}`, at: now(), read: false });
    const open = () => {
      if (!["sent", "viewed"].includes(statusOf(q)))
        throw new Error("This quotation is no longer open for a response.");
    };

    switch (r.kind) {
      case "viewed":
        if (q.status === "draft") break;
        q.views += 1;
        if (statusOf(q) === "sent") {
          q.status = "viewed";
          log("viewed", `${who} opened the quotation`);
          notify(`${who} opened ${q.number}`);
        }
        break;
      case "accept": {
        open();
        const items = q.items.map((i) => (i.optional ? { ...i, selected: r.optionalItemIds.includes(i.id) } : i));
        if (r.revision !== q.revision || r.total !== totals({ ...q, items }).total)
          throw Object.assign(new Error("This quotation changed while you were reading it."), { status: 409 });
        q.items = items;
        q.status = "accepted";
        q.acceptance = { name: r.name, at: now(), mode: r.mode, signature: r.signature };
        log("accepted", `${r.name} accepted and signed`);
        notify(`${r.name} accepted ${q.number}`);
        break;
      }
      case "decline":
        open();
        q.status = "declined";
        q.declineReason = r.reason;
        log("declined", `${who} declined`);
        notify(`${who} declined ${q.number}`);
        break;
      case "message":
        q.messages.push({ id: uid("ms"), from: "client", author: who, text: r.text, at: now() });
        log("message", `${who} asked a question`);
        notify(`${who} asked a question on ${q.number}`);
        break;
      case "report":
        db.reports.unshift({
          id: uid("rp"), quoteNumber: q.number, business: db.brand.businessName, ownerEmail: db.brand.email,
          reason: r.reason, detail: r.detail, reportedBy: q.client.email, status: "open", at: now(),
        });
        break;
    }
    write(db);
    return structuredClone(q) as Quote;
  },
};
