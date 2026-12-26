import type { Activity, Database, Quote } from "../types";
import { seedDatabase } from "../mock/seed";
import { now } from "../dates";
import { uid } from "../utils";
import { statusOf, totals } from "../money";
import { scopes, type Api } from "./types";

/** A pretend backend kept in localStorage, so the whole UI can be used before integration. */
const KEY = "proffer-demo-v2";
const OLD_KEY = "proffer-demo-v1";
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
      localStorage.removeItem(OLD_KEY);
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

export const mockApi: Api = {
  async load(scope) {
    await wait();
    const db = read();
    return Object.fromEntries(scopes[scope].map((k) => [k, db[k]])) as Partial<Database>;
  },

  async save(collection, item) {
    const db = read();
    const list = db[collection] as { id: string }[];
    const at = list.findIndex((x) => x.id === item.id);
    if (at >= 0) list[at] = item;
    else list.unshift(item);
    write(db);
    await wait(150);
  },

  async remove(collection, id) {
    const db = read();
    const list = db[collection] as { id: string }[];
    const at = list.findIndex((x) => x.id === id);
    if (collection === "quotes" && db.quotes[at]?.status === "accepted")
      throw new Error("Accepted quotations are kept as a record. Archive it instead.");
    if (at >= 0) list.splice(at, 1);
    write(db);
    await wait(150);
  },

  async saveRecord(name, value) {
    const db = read();
    Object.assign(db, { [name]: value });
    write(db);
    await wait(150);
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
