import "server-only";
import { ObjectId } from "mongodb";
import { formatDate } from "@/lib/dates";
import { isBasic } from "@/lib/features";
import type { Activity } from "@/lib/types";
import { getDb, type Business, type Db, type StoredQuote } from "./db";
import { limit } from "./http";
import { sendMail } from "./mail";
import { change, entry, fromBusiness, tellBusiness } from "./quotes";
import * as schemas from "./schemas";

const DAY = 86_400_000;
/** A reminder that could not go out on its day is still sent within a week, but never long after. */
const LATE = 7;

const today = () => new Date().toISOString().slice(0, 10);
/** Whole days until the last day. 0 on the day itself. */
const daysLeft = (q: StoredQuote) => Math.round((Date.parse(q.validUntil) - Date.parse(today())) / DAY);
const since = (a: Activity | undefined) => (a ? (Date.now() - Date.parse(a.at)) / DAY : Infinity);

/** Which reminder a client is due, if any. There are at most two for each validity date. */
function dueReminder(q: StoredQuote, r: Business["settings"]["reminders"]): "sent" | "expiry" | null {
  // When the client asked something last, it is the business that owes a reply.
  if (q.messages.at(-1)?.from === "client") return null;
  const contact = since(q.activity.find((a) => a.kind === "sent" || a.kind === "reminder"));
  if (contact < 0.8) return null;
  if (daysLeft(q) <= r.beforeExpiryDays && q.reminded?.expiry !== q.validUntil) return "expiry";
  const after = Math.max(1, r.afterDays) - 0.2; // The job does not run at the same second every day.
  const sent = since(q.activity.find((a) => a.kind === "sent"));
  return sent >= after && sent <= after + LATE && contact >= after && q.reminded?.sent !== q.validUntil ? "sent" : null;
}

const isWaiting = (q: StoredQuote) => (q.status === "sent" || q.status === "viewed") && !q.removed && !q.archived && daysLeft(q) >= 0;

async function remind(d: Db, b: Business, id: string) {
  const owner = await d.members.findOne({ businessId: b._id, access: "Owner" });
  const user = owner && (await d.users.findOne({ _id: new ObjectId(owner._id) }));
  // Same rule as sending by hand: no email in someone's name until their own address is confirmed.
  if (!user?.emailVerified) return;
  let kind: "sent" | "expiry" | null = null;
  let log: Activity | undefined;
  // Recorded first, so that two runs at once cannot both send it.
  const q = await change(id, b._id, (x) => {
    kind = isWaiting(x) ? dueReminder(x, b.settings.reminders) : null;
    if (!kind) return x;
    log = entry("reminder", `Reminder sent to ${x.client.email}`);
    return { ...x, reminded: { ...x.reminded, [kind]: x.validUntil }, activity: [log, ...x.activity] };
  });
  if (!kind || !log) return;
  const name = q.client.name.split(" ")[0];
  const from = fromBusiness({ business: b, user }, q);
  try {
    await limit(`email:${b._id}`, 100, 86_400);
    await sendMail({
      ...from,
      to: q.client.email,
      subject: `Reminder: quotation ${q.number.replace(/[\r\n]/g, " ")}`,
      text: `Hello${name ? ` ${name}` : ""},\n\nThis is a reminder about our quotation for ${q.title}. It is valid until ${formatDate(q.validUntil, "long")}. You can read it, ask questions and accept it online.\n\n${(q.brand ?? b.brand).businessName}`,
    });
  } catch (e) {
    // Not sent after all. Take the record back, so that tomorrow's run tries again.
    const [was, id_] = [kind, log.id];
    await change(id, b._id, (x) => ({ ...x, reminded: { ...x.reminded, [was]: undefined }, activity: x.activity.filter((a) => a.id !== id_) }));
    throw e;
  }
}

async function warn(d: Db, b: Business, id: string) {
  let first = false;
  const q = await change(id, b._id, (x) => {
    first = isWaiting(x) && x.reminded?.owner !== x.validUntil;
    return first ? { ...x, reminded: { ...x.reminded, owner: x.validUntil } } : x;
  });
  if (!first) return;
  const left = daysLeft(q);
  await tellBusiness(b, q, "expiring", `${q.number} for ${q.client.name || q.client.company || "your client"} expires ${left === 0 ? "today" : left === 1 ? "tomorrow" : `in ${left} days`}`);
}

/** Reminds clients who have not replied, and warns businesses about quotations that end within two days. */
export async function dailyReminders(each: <T>(name: string, items: AsyncIterable<T>, run: (item: T) => Promise<unknown>) => Promise<void>) {
  const d = await getDb();
  const open = { status: { $in: ["sent" as const, "viewed" as const] }, archived: false, removed: { $ne: true } };
  const soon = new Date(Date.now() + 2 * DAY).toISOString().slice(0, 10);

  await each("expiry warnings", d.quotes.find({ ...open, validUntil: { $gte: today(), $lte: soon } }), async (q) => {
    if (q.reminded?.owner === q.validUntil) return;
    const b = await d.businesses.findOne({ _id: q.businessId, suspended: false });
    if (b) await warn(d, b, q._id);
  });

  const businesses = await d.businesses.find({ "settings.reminders.enabled": true, suspended: false }).toArray();
  for (const b of businesses) {
    if (isBasic(b.settings.plan)) continue;
    await each("client reminders", d.quotes.find({ ...open, businessId: b._id, validUntil: { $gte: today() } }), async (q) => {
      if (dueReminder(q, b.settings.reminders) && schemas.sendInput.shape.to.safeParse(q.client.email).success) await remind(d, b, q._id);
    });
  }
}
