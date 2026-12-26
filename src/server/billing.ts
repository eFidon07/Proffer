import "server-only";
import type { Each } from "./daily";
import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import type { PaymentResult, PlanState } from "@/lib/api/types";
import { formatDate } from "@/lib/dates";
import { features } from "@/lib/features";
import { formatMoney } from "@/lib/money";
import { site } from "@/lib/site";
import type { Billing, PlanId } from "@/lib/types";
import { uid } from "@/lib/utils";
import { getDb, type Business, type Db, type StoredBilling, type StoredPayment } from "./db";
import { siteUrl } from "./env";
import { HttpError, limit } from "./http";
import { sendMailLater } from "./mail";
import { chargeCard, initialize, isFromPaystack, kobo, PaystackError, refund, verify, type Transaction } from "./paystack";
import { requireAccess, type Session } from "./session";
import { report } from "./report";

/**
 * How paying works: people pay on Paystack's page for one month at a time. If they used a card that can
 * be charged again, the daily job charges it before the month ends. Everyone else gets a reminder.
 * Only `settle` turns a payment into time on a plan, and only after asking Paystack what happened.
 */

const DAY = 86_400_000;
/** Days a plan keeps working after a missed payment. */
const GRACE = 3;
const MAX_ATTEMPTS = 4;

const rank: Record<PlanId, number> = { free: 0, pro: 1, business: 2 };
const names: Record<PlanId, string> = { free: "Free", pro: "Pro", business: "Business" };
const now = () => new Date().toISOString();
const inDays = (n: number) => new Date(Date.now() + n * DAY).toISOString();
const planPage = () => `${siteUrl()}/settings?tab=plan`;

/** The same day next month, or the last day when that month is shorter. */
export function addMonths(iso: string, n: number) {
  const d = new Date(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.toISOString();
}

/** What the owner sees. Card codes stay on the server. */
export function billingOf(b: Business): Billing | null {
  const x = b.billing;
  return x
    ? { trial: x.trial, price: x.price, paidUntil: x.paidUntil, nextPlan: x.nextPlan, card: x.card?.label ?? null, method: x.method, pastDue: x.attempts > 0 }
    : null;
}
const stateOf = (b: Business): PlanState => ({ plan: b.settings.plan, billing: billingOf(b) });

const isActive = (b: Business) => !!b.billing && !b.billing.trial && b.billing.paidUntil > now();

/** What the unused part of the paid time is worth. */
function unused(x: StoredBilling) {
  const total = Date.parse(x.paidUntil) - Date.parse(x.periodStart);
  const left = Date.parse(x.paidUntil) - Date.now();
  return total > 0 ? x.value * Math.min(1, Math.max(0, left / total)) : 0;
}

async function tellOwner(d: Db, businessId: string, text: string, email?: { text: string; label?: string; url?: string }) {
  const owner = await d.members.findOne({ businessId, access: "Owner" });
  if (!owner) return;
  await d.notices.insertOne({ _id: uid("no"), userId: owner._id, text, href: "/settings?tab=plan", at: now(), read: false });
  const user = email && (await d.users.findOne({ _id: new ObjectId(owner._id) }));
  if (user)
    sendMailLater({ to: user.email, subject: text, text: email.text, link: { label: email.label ?? "Open your plan", url: email.url ?? planPage() } });
}

async function tellAdmins(d: Db, subject: string, text: string) {
  for (const u of await d.users.find({ role: "admin" }).toArray())
    sendMailLater({ to: u.email, subject, text, link: { label: "Open payments", url: `${siteUrl()}/admin/billing` } });
}

/* ---------- The owner's side ---------- */

function requireOwner(s: Session) {
  requireAccess(s, "Owner");
  if (!features.paidPlans) throw new HttpError(404, "Paid plans are not available yet.");
}

/** Opens a checkout for a new plan, a bigger one, or another month of the same one. */
export async function startCheckout(s: Session, plan: PlanId): Promise<{ url: string }> {
  requireOwner(s);
  await limit(`checkout:${s.business._id}`, 20, 3600);
  const d = await getDb();
  const target = await d.plans.findOne({ _id: plan });
  if (!target || plan === "free" || target.price <= 0) throw new HttpError(422, "This plan cannot be bought.");
  const b = s.business;
  const active = isActive(b);
  if (active && rank[plan] < rank[b.settings.plan]) throw new HttpError(409, "You have already paid for a larger plan. Moving down happens when it ends.");
  if (active && plan === b.settings.plan && b.billing!.paidUntil > inDays(40))
    throw new HttpError(409, `You have already paid until ${formatDate(b.billing!.paidUntil, "long")}.`);

  const credit = active && plan !== b.settings.plan ? unused(b.billing!) : 0;
  const amount = Math.max(100, Math.round(target.price - credit));
  const reference = `PF-${randomBytes(12).toString("hex")}`;
  await d.payments.insertOne({
    _id: reference, businessId: b._id, kind: "checkout", userName: s.user.name, plan, price: target.price, amount, method: "", status: "pending", at: now(),
  });
  try {
    const { authorization_url } = await initialize({ email: s.user.email, amount, reference, callback: `${planPage()}&payment=${reference}` });
    return { url: authorization_url };
  } catch (e) {
    await d.payments.updateOne({ _id: reference }, { $set: { status: "abandoned" } });
    if (!(e instanceof PaystackError)) throw e;
    report("Paystack could not open a checkout.", e);
    throw new HttpError(502, "The payment page could not be opened. Try again in a moment.");
  }
}

/** Moves to a smaller plan when the paid time ends, or takes that back. */
export async function changePlan(s: Session, plan: PlanId): Promise<PlanState> {
  requireOwner(s);
  const b = s.business;
  const current = b.settings.plan;
  if (!b.billing || b.billing.trial) throw new HttpError(409, "There is no paid plan to change. Reload the page.");
  if (rank[plan] > rank[current]) throw new HttpError(409, "Pay for the larger plan to move to it.");
  const { businesses } = await getDb();
  const after = await businesses.findOneAndUpdate(
    { _id: b._id, "settings.plan": current, billing: { $exists: true } },
    { $set: { "billing.nextPlan": plan === current ? null : plan } },
    { returnDocument: "after" },
  );
  if (!after) throw new HttpError(409, "Your plan has just changed. Reload the page.");
  return stateOf(after);
}

/** Called when someone comes back from Paystack's page. The webhook may already have done the work. */
export async function confirmPayment(s: Session, reference: string): Promise<PaymentResult> {
  requireAccess(s, "Owner");
  await limit(`confirm:${s.business._id}`, 60, 3600);
  const d = await getDb();
  if (!(await d.payments.findOne({ _id: reference, businessId: s.business._id }))) throw new HttpError(404, "This payment was not found.");
  const status = await settle(reference);
  return { status, ...stateOf((await d.businesses.findOne({ _id: s.business._id }))!) };
}

/* ---------- Money that arrived ---------- */

function describe(t: Transaction) {
  const a = t.authorization;
  if (t.channel === "card" && a?.last4) return `${(a.brand || "Card").replace(/^./, (c) => c.toUpperCase())} ending ${a.last4}`;
  const channel = (t.channel || "Other").replace(/_/g, " ");
  return channel === "ussd" ? "USSD" : channel[0].toUpperCase() + channel.slice(1);
}

/** The plan and the dates a payment buys. */
function buy(b: Business, p: StoredPayment, t: Transaction): { plan: PlanId; billing: StoredBilling } {
  const old = b.billing;
  const active = isActive(b);
  const a = t.authorization;
  const card = a?.reusable && a.authorization_code && t.customer?.email ? { code: a.authorization_code, email: t.customer.email, label: describe(t) } : (old?.card ?? null);
  const base = { trial: false, reference: p._id, card, method: describe(t), attempts: 0, tryAt: "", periodStart: now() };

  if (p.kind === "renewal") {
    // Continues from the old date, so a late charge does not give days away.
    const from = old && old.paidUntil > inDays(-7) ? old.paidUntil : now();
    const nextPlan = old?.nextPlan && old.nextPlan !== p.plan ? old.nextPlan : null;
    return { plan: p.plan, billing: { ...base, price: p.price, value: p.amount, paidUntil: addMonths(from, 1), nextPlan } };
  }
  const current = b.settings.plan;
  const left = active ? unused(old!) : 0;
  // A checkout for a smaller plan, left open from before, becomes extra time on the plan they have now.
  const keep = active && rank[current] >= rank[p.plan];
  const price = keep && current !== p.plan ? old!.price : p.price;
  const share = keep ? p.amount / price : (left + p.amount) / price;
  const from = keep ? old!.paidUntil : now();
  // Normally exactly one month. It is less only when the same unused time was offered against two checkouts.
  const paidUntil = share > 0.95 && share < 1.05 ? addMonths(from, 1) : new Date(Date.parse(from) + share * 30 * DAY).toISOString();
  return { plan: keep ? current : p.plan, billing: { ...base, price, value: left + p.amount, paidUntil, nextPlan: null } };
}

/** Asks Paystack about a payment and, if it was paid, gives what was bought. Safe to call many times, and at once. */
export async function settle(reference: string): Promise<PaymentResult["status"]> {
  const d = await getDb();
  const p = await d.payments.findOne({ _id: reference });
  if (!p) return "failed";
  if (["paid", "refunding", "refunded"].includes(p.status)) return "paid";
  const t = await verify(reference);
  if (!t) return "failed";
  if (t.status !== "success") return ["failed", "abandoned", "reversed"].includes(t.status) ? "failed" : "pending";
  if (t.reference !== reference || t.currency !== "NGN" || t.amount < kobo(p.amount)) {
    report(`Payment ${reference} does not match what was asked for. Check it on Paystack.`);
    return "failed";
  }
  const session = d.client.startSession();
  let orphan = false;
  let bought: { plan: PlanId; billing: StoredBilling } | undefined;
  try {
    await session.withTransaction(async () => {
      bought = undefined;
      const claimed = await d.payments.updateOne(
        { _id: reference, status: { $in: ["pending", "abandoned", "failed"] } },
        { $set: { status: "paid", method: describe(t), at: now() } },
        { session },
      );
      if (!claimed.modifiedCount) return;
      const b = await d.businesses.findOne({ _id: p.businessId }, { session });
      orphan = !b;
      if (!b) return;
      bought = buy(b, p, t);
      await d.businesses.updateOne({ _id: b._id }, { $set: { "settings.plan": bought.plan, billing: bought.billing } }, { session });
    });
  } finally {
    await session.endSession();
  }
  if (orphan) await tellAdmins(d, `Payment ${reference} has no account`, `${formatMoney(p.amount)} was paid for an account that has since been deleted. Refund it under Plans and billing.`);
  if (bought) await tellOwner(d, p.businessId, `Payment received: ${formatMoney(p.amount)}. ${names[bought.plan]} is paid until ${formatDate(bought.billing.paidUntil)}`);
  return "paid";
}

/* ---------- Refunds ---------- */

/** Undoes what the newest payment bought. Paid time before it is kept. */
function withoutLast(b: Business, amount: number) {
  const before = addMonths(b.billing!.paidUntil, -1);
  return before > now() ? { "billing.paidUntil": before, "billing.value": Math.max(0, b.billing!.value - amount), "billing.reference": "" } : null;
}

export async function refundPayment(id: string): Promise<void> {
  const d = await getDb();
  const p = await d.payments.findOneAndUpdate({ _id: id, status: "paid", disputed: { $ne: true } }, { $set: { status: "refunding" } });
  if (!p && (await d.payments.findOne({ _id: id, disputed: true })))
    throw new HttpError(409, "The customer has disputed this payment. Answer the dispute on your Paystack dashboard, or the money could go back twice.");
  if (!p) throw new HttpError(409, "Only a completed payment can be refunded. Reload the page.");
  let status: string;
  try {
    ({ status } = await refund(id));
  } catch (e) {
    // With no answer, the refund may have gone through. It stays "refunding" until the daily job finds out.
    if (e instanceof PaystackError && !e.refused) throw new HttpError(502, "Paystack did not answer. Check the refund on your Paystack dashboard before you try again.");
    await d.payments.updateOne({ _id: id, status: "refunding" }, { $set: { status: "paid" } });
    if (e instanceof PaystackError) throw new HttpError(502, `Paystack did not accept the refund: ${e.message}`);
    throw e;
  }
  // No more charges while the money is on its way back.
  const b = await d.businesses.findOne({ _id: p.businessId, "billing.reference": id });
  if (b && !withoutLast(b, p.amount))
    await d.businesses.updateOne({ _id: b._id, "billing.reference": id }, { $set: { "billing.nextPlan": "free", "billing.card": null } });
  if (status === "processed") await finishRefund(id);
}

async function finishRefund(id: string) {
  const d = await getDb();
  const p = await d.payments.findOneAndUpdate({ _id: id, status: { $in: ["paid", "refunding"] } }, { $set: { status: "refunded" }, $unset: { disputed: "" } });
  if (!p) return;
  const b = await d.businesses.findOne({ _id: p.businessId, "billing.reference": id });
  if (b) {
    const shorter = withoutLast(b, p.amount);
    await d.businesses.updateOne(
      { _id: b._id, "billing.reference": id },
      shorter ? { $set: shorter } : { $set: { "settings.plan": "free" }, $unset: { billing: "" } },
    );
  }
  await tellOwner(d, p.businessId, `Your payment of ${formatMoney(p.amount)} was refunded`);
}

/* ---------- Disputes ---------- */

/** What Paystack sends when a customer asks their bank for the money back. */
interface Dispute {
  id?: unknown;
  /** "merchant-accepted" returns the money, "declined" keeps it. */
  resolution?: unknown;
  refund_amount?: unknown;
  transaction?: { reference?: unknown };
}

/** Disputes are answered on Paystack's dashboard. This stops further charges, tells the admins, and records how it ended. */
async function handleDispute(event: string, data: Dispute) {
  const reference = data.transaction?.reference;
  if (typeof reference !== "string" || data.id == null) return;
  const d = await getDb();
  const disputeId = String(data.id);
  if (event !== "charge.dispute.resolve") {
    // Paystack repeats this every few hours, and a late copy can arrive after the end. Only the first one counts.
    const p = await d.payments.findOneAndUpdate({ _id: reference, status: { $in: ["paid", "refunding"] }, disputeId: { $ne: disputeId } }, { $set: { disputeId, disputed: true } });
    if (!p) return;
    await d.businesses.updateOne({ _id: p.businessId, "billing.card": { $ne: null } }, { $set: { "billing.card": null } });
    return tellAdmins(d, `${p.userName} disputed a payment of ${formatMoney(p.amount)}`, `They asked their bank to return payment ${reference}. Open Disputes on your Paystack dashboard and answer before the deadline shown there. If you do not, you can lose the money. Do not refund it as well. Their card will not be charged again.`);
  }
  const p = await d.payments.findOneAndUpdate({ _id: reference }, { $set: { disputeId }, $unset: { disputed: "" } });
  if (!p || (p.disputeId === disputeId && !p.disputed)) return;
  const returned = data.refund_amount == null ? kobo(p.amount) : Number(data.refund_amount);
  if (data.resolution === "merchant-accepted" && returned >= kobo(p.amount)) {
    await finishRefund(reference);
    return tellAdmins(d, `The dispute about ${reference} ended: the money goes back`, `${formatMoney(p.amount)} goes back to ${p.userName}. The payment is marked as refunded, and the time it bought has ended.`);
  }
  if (data.resolution === "declined")
    return tellAdmins(d, `The dispute about ${reference} ended: you keep the money`, `${p.userName} keeps their plan until the time they paid for ends. They must pay for the next month themselves, because their card was removed.`);
  return tellAdmins(d, `The dispute about ${reference} has ended`, `Paystack did not say clearly who keeps the ${formatMoney(p.amount)}, or only part of it goes back. Check it on your Paystack dashboard. If all of it went back, move ${p.userName} to Free.`);
}

/* ---------- Webhook ---------- */

export async function handleWebhook(req: Request) {
  const body = await req.text();
  if (!isFromPaystack(req.headers.get("paystack-signature"), body)) throw new HttpError(401, "The signature is not valid.");
  const { event, data } = JSON.parse(body) as { event?: string; data?: Dispute & { reference?: unknown; transaction_reference?: unknown; amount?: unknown } };
  if (event === "charge.success" && typeof data?.reference === "string") await settle(data.reference);
  if (event?.startsWith("charge.dispute.") && data) return handleDispute(event, data);
  if (!event?.startsWith("refund.") || typeof data?.transaction_reference !== "string") return;
  const id = data.transaction_reference;
  const d = await getDb();
  const p = await d.payments.findOne({ _id: id });
  if (!p) return;
  if (event === "refund.processed") {
    // Someone can refund part of a payment on Paystack's dashboard. That does not end the plan.
    if (p.status === "refunding" || Number(data.amount) >= kobo(p.amount)) await finishRefund(id);
  } else if (event === "refund.failed") {
    const done = await d.payments.updateOne({ _id: id, status: "refunding" }, { $set: { status: "paid" } });
    if (done.modifiedCount) await tellAdmins(d, `The refund of ${id} failed`, `Paystack could not refund ${formatMoney(p.amount)} to ${p.userName}. The payment is marked as paid again. Check it on your Paystack dashboard.`);
  } else if (event === "refund.needs-attention")
    await tellAdmins(d, `The refund of ${id} needs bank details`, `Paystack needs the bank details of ${p.userName} to return ${formatMoney(p.amount)}. Add them on your Paystack dashboard.`);
}

/* ---------- Every day ---------- */

/** Puts a business back on Free, unless something was paid in the meantime. */
async function endPlan(d: Db, b: Business, why: string) {
  const done = await d.businesses.updateOne(
    { _id: b._id, "billing.paidUntil": b.billing!.paidUntil },
    { $set: { "settings.plan": "free" }, $unset: { billing: "" } },
  );
  if (!done.modifiedCount) return;
  await tellOwner(d, b._id, `Your ${names[b.settings.plan]} ${b.billing!.trial ? "trial" : "plan"} has ended`, {
    text: `${why} You are now on the Free plan. Your quotations are all still there, and you can choose a plan again at any time.`,
  });
}

async function renewalFailed(d: Db, p: StoredPayment) {
  const failed = await d.payments.updateOne({ _id: p._id, status: "pending" }, { $set: { status: "failed" } });
  const b = failed.modifiedCount ? await d.businesses.findOne({ _id: p.businessId }) : null;
  if (b?.billing?.attempts !== 1) return;
  await tellOwner(d, b._id, `We could not charge ${p.method}`, {
    text: `We tried to take ${formatMoney(p.amount)} for ${names[p.plan]} from ${p.method}, but the bank did not allow it. We will try again over the next few days. To keep your plan without waiting, pay with another card or by bank transfer.`,
    label: "Pay now",
  });
}

async function charge(d: Db, b: Business) {
  const x = b.billing!;
  const plan = x.nextPlan ?? b.settings.plan;
  const target = (await d.plans.findOne({ _id: plan }))!;
  // Only one run can take this step, so a card is never charged twice for one month.
  const claimed = await d.businesses.updateOne(
    { _id: b._id, suspended: false, "billing.paidUntil": x.paidUntil, "billing.attempts": x.attempts, "billing.nextPlan": x.nextPlan, "billing.card.code": x.card!.code },
    { $inc: { "billing.attempts": 1 }, $set: { "billing.tryAt": new Date(Date.now() + 20 * 3_600_000).toISOString() } },
  );
  if (!claimed.modifiedCount) return;
  const owner = await d.members.findOne({ businessId: b._id, access: "Owner" });
  const user = owner && (await d.users.findOne({ _id: new ObjectId(owner._id) }));
  const p: StoredPayment = {
    _id: `PF-${randomBytes(12).toString("hex")}`, businessId: b._id, kind: "renewal", userName: user?.name ?? b.brand.businessName, plan, price: target.price,
    amount: target.price, method: x.card!.label, status: "pending", at: now(),
  };
  await d.payments.insertOne(p);
  let t: Transaction;
  try {
    t = await chargeCard({ code: x.card!.code, email: x.card!.email, amount: p.amount, reference: p._id });
  } catch (e) {
    // With no answer, the card may have been charged. The next run asks before it tries again.
    if (e instanceof PaystackError && e.refused) return renewalFailed(d, p);
    throw e;
  }
  if (t.paused && t.authorization_url)
    return tellOwner(d, b._id, "Your bank needs you to approve a payment", {
      text: `Your bank wants you to approve ${formatMoney(p.amount)} for ${names[plan]} before it goes through.`, label: "Approve the payment", url: t.authorization_url,
    });
  if (t.status === "success") await settle(p._id);
  else if (t.status === "failed") await renewalFailed(d, p);
}

/** Finds out about payments whose webhook never came. */
async function recheck(d: Db, p: StoredPayment) {
  if (p.status === "refunding") {
    if ((await verify(p._id))?.status === "reversed") await finishRefund(p._id);
    return;
  }
  const status = await settle(p._id);
  if (status === "paid") return;
  const old = p.at < inDays(-3);
  if (p.kind === "renewal" && (status === "failed" || old)) await renewalFailed(d, p);
  else if (p.kind === "checkout" && old) await d.payments.updateOne({ _id: p._id, status: "pending" }, { $set: { status: "abandoned" } });
}

/** Everything about plans that depends on the date. `each` runs a list one by one and carries on after an error. */
export async function dailyBilling(each: Each) {
  const d = await getDb();
  await each("payments checked", d.payments.find({ status: { $in: ["pending", "refunding"] }, at: { $lt: new Date(Date.now() - 600_000).toISOString() } }), (p) => recheck(d, p));

  await each("plans ended", d.businesses.find({ "billing.paidUntil": { $lte: now() }, "billing.nextPlan": "free" }), (b) =>
    endPlan(d, b, b.billing!.trial ? "Your trial is over." : "You asked to move to Free when your paid time ended."));
  await each("plans ended", d.businesses.find({ "billing.paidUntil": { $lte: inDays(-GRACE) }, "billing.card": null }), (b) =>
    endPlan(d, b, "We did not receive a payment for the next month."));

  await each("cards charged", d.businesses.find({ suspended: false, "billing.paidUntil": { $lte: inDays(1) }, "billing.card": { $ne: null }, "billing.nextPlan": { $ne: "free" }, "billing.tryAt": { $lte: now() } }), async (b) => {
    const x = b.billing!;
    // A move to a smaller plan waits until the time on the larger one is used up.
    if (x.nextPlan && x.paidUntil > now()) return;
    if (await d.payments.findOne({ businessId: b._id, kind: "renewal", status: "pending" })) return;
    if (x.attempts >= MAX_ATTEMPTS) return endPlan(d, b, `We could not charge ${x.card!.label}.`);
    return charge(d, b);
  });

  await each("payment reminders", d.businesses.find({ suspended: false, "billing.paidUntil": { $lte: inDays(GRACE) } }), async (b) => {
    const x = b.billing!;
    if (x.noticeFor === x.paidUntil || (x.nextPlan === "free" && !x.trial)) return;
    // A smaller plan can be paid for only once the larger one has ended.
    if (!x.card && !x.trial && x.nextPlan && x.paidUntil > now()) return;
    const day = formatDate(x.paidUntil, "long");
    const plan = names[x.nextPlan && !x.trial ? x.nextPlan : b.settings.plan];
    const price = (await d.plans.findOne({ _id: x.trial ? b.settings.plan : (x.nextPlan ?? b.settings.plan) }))!.price;
    if (x.card && price === x.price) return;
    const claimed = await d.businesses.updateOne({ _id: b._id, "billing.paidUntil": x.paidUntil, "billing.noticeFor": { $ne: x.paidUntil } }, { $set: { "billing.noticeFor": x.paidUntil } });
    if (!claimed.modifiedCount) return;
    if (x.card)
      return tellOwner(d, b._id, `${plan} will cost ${formatMoney(price)} a month from ${day}`, {
        text: `You pay ${formatMoney(x.price)} a month now. Your next payment, on or just before ${day}, will be ${formatMoney(price)}. You can change your plan before then.`,
      });
    return tellOwner(d, b._id, x.trial ? `Your ${plan} trial ends on ${day}` : `Your ${plan} plan is paid until ${day}`, {
      text: x.trial
        ? `To keep ${plan}, choose it in Settings. It costs ${formatMoney(price)} a month. If you do nothing, you move to Free and keep all your quotations.`
        : `Your last payment method cannot renew by itself. To keep ${plan}, pay ${formatMoney(price)} for another month. If you do nothing, you move to Free ${GRACE} days later and keep all your quotations.`,
      label: x.trial ? `Keep ${site.name} ${plan}` : "Pay for another month",
    });
  });
}

