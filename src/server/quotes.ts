import "server-only";
import { isDeepStrictEqual } from "node:util";
import { ObjectId } from "mongodb";
import type { ClientResponse, PublicQuote, QuotesPart, SendInput } from "@/lib/api/types";
import { isBasic } from "@/lib/features";
import { totals } from "@/lib/money";
import { sendProblems } from "@/lib/send-check";
import { site } from "@/lib/site";
import type { Activity, ActivityKind, Brand, Quote } from "@/lib/types";
import { uid } from "@/lib/utils";
import { getDb, withId, type Business, type StoredQuote } from "./db";
import { siteUrl } from "./env";
import { imagesIn, releaseImages, removeUnusedImages, storeImages } from "./files";
import { clientIp, HttpError, isDuplicate, limit } from "./http";
import { sendMail, sendMailLater } from "./mail";
import * as schemas from "./schemas";
import { getSession, requireAccess, type Session } from "./session";

const now = () => new Date().toISOString();
export const entry = (kind: ActivityKind, text: string): Activity => ({ id: uid("ac"), kind, text, at: now() });
const isLocked = (q: StoredQuote) => q.status === "accepted" || q.status === "declined";

/** The last day counts everywhere on Earth, so this is a little later than what the screens show. */
const isExpired = (q: Pick<Quote, "validUntil">) => Date.now() > Date.parse(`${q.validUntil}T23:59:59Z`) + 12 * 3_600_000;

function checkReady(q: StoredQuote) {
  const [problem] = sendProblems(q);
  if (problem) throw new HttpError(422, `This quotation is not ready to send. ${problem}`);
}

/** Leaves out what only the server needs. */
export function toQuote(q: StoredQuote): Quote {
  const { businessId: _b, version: _v, editedBy: _e, sentAt: _s, removed: _r, evidence: _x, reminded: _d, ...rest } = withId(q);
  return rest;
}

/* ---------- The business's side ---------- */

/** Stops a part at whichever comes first. Netlify refuses answers over 20 MB. */
const PART = { quotes: 500, bytes: 6_000_000 };

/** The most recently changed quotations, or the ones after `after`. */
export async function quotesPart(businessId: string, after?: string | null): Promise<QuotesPart> {
  const { quotes } = await getDb();
  const [updatedAt, _id] = after?.split("~") ?? [];
  if (after && (!updatedAt || !_id)) throw new HttpError(400, "Reload the page and try again.");
  const cursor = quotes
    .find({ businessId, ...(after && { $or: [{ updatedAt: { $lt: updatedAt } }, { updatedAt, _id: { $lt: _id } }] }) })
    .sort({ updatedAt: -1, _id: -1 });
  const part: Quote[] = [];
  let bytes = 0;
  for await (const q of cursor.batchSize(200)) {
    const last = part.at(-1);
    if (last && (part.length === PART.quotes || bytes > PART.bytes)) return { quotes: part, older: `${last.updatedAt}~${last.id}` };
    const quote = toQuote(q);
    part.push(quote);
    bytes += JSON.stringify(quote).length;
  }
  return { quotes: part, older: null };
}

/** Applies a change to the newest copy, and starts again if someone else wrote in between. */
export async function change(id: string, businessId: string | null, edit: (q: StoredQuote) => StoredQuote | Promise<StoredQuote>) {
  const { quotes } = await getDb();
  for (let attempt = 0; attempt < 6; attempt++) {
    const stored = await quotes.findOne(businessId ? { _id: id, businessId } : { _id: id });
    if (!stored) throw new HttpError(404, "This quotation no longer exists.");
    const next = await edit(stored);
    if (next === stored) return stored;
    const { _id: _, ...rest } = { ...next, version: stored.version + 1 };
    const done = await quotes.replaceOne({ _id: id, version: stored.version }, rest);
    if (done.matchedCount) return { ...next, version: stored.version + 1 };
  }
  throw new HttpError(409, "This quotation is being changed by someone else. Try again in a moment.");
}

const numberTaken = (number: string) => new HttpError(409, `You already have a quotation numbered ${number}.`);

/** Takes the next number. Skips any that are already used, for example after "Next number" was lowered. */
async function takeNumber(businessId: string) {
  const { businesses, quotes } = await getDb();
  for (;;) {
    const b = await businesses.findOneAndUpdate({ _id: businessId }, { $inc: { "settings.nextNumber": 1 } }, { returnDocument: "before" });
    if (!b) throw new HttpError(404, "This business no longer exists.");
    const { numberPrefix, nextNumber } = b.settings;
    const number = `${numberPrefix}${nextNumber}`;
    if (!(await quotes.findOne({ businessId, number }, { projection: { _id: 1 } }))) return number;
    const used = await quotes.find({ businessId, number: { $gte: numberPrefix } }, { projection: { number: 1 } }).toArray();
    const highest = Math.max(...used.map((q) => (q.number.startsWith(numberPrefix) ? Number(q.number.slice(numberPrefix.length)) || 0 : 0)));
    await businesses.updateOne({ _id: businessId }, { $max: { "settings.nextNumber": highest + 1 } });
  }
}

async function create(s: Session, input: schemas.QuoteInput) {
  const d = await getDb();
  if (!schemas.newId.test(input.id)) throw new HttpError(422, "This quotation could not be created. Reload the page and try again.");
  const plan = await d.plans.findOne({ _id: s.business.settings.plan });
  if (plan?.quotesPerMonth != null) {
    const month = now().slice(0, 7);
    const used = await d.quotes.countDocuments({ businessId: s.business._id, createdAt: { $gte: month } });
    if (used >= plan.quotesPerMonth)
      throw new HttpError(403, `Your plan includes ${plan.quotesPerMonth} quotations a month, and you have used them all. You can create more from the 1st.`);
  }
  const template = input.templateId ? await d.templates.findOne({ _id: input.templateId }) : null;
  if (template?.tier === "pro" && isBasic(s.business.settings.plan)) throw new HttpError(403, "This template is part of Pro. Choose a plan in Settings to use it.");
  const { id, status: _s, messages: _m, revision: _r, brand: _b, ...rest } = input;
  const quote: StoredQuote = {
    ...rest,
    _id: id,
    businessId: s.business._id,
    number: await takeNumber(s.business._id),
    status: "draft",
    views: 0,
    activity: [entry("created", input.activity.at(-1)?.text || "Created")],
    messages: [],
    revision: 1,
    archived: false,
    createdAt: now(),
    updatedAt: now(),
    version: 1,
    editedBy: s.user.id,
  };
  try {
    await d.quotes.insertOne(quote);
  } catch (e) {
    if (isDuplicate(e)) throw new HttpError(409, "This quotation could not be created. Reload the page and try again.");
    throw e;
  }
  if (input.templateId) await d.templates.updateOne({ _id: input.templateId }, { $inc: { uses: 1 } });
  return quote;
}

function markSent(q: StoredQuote, brand: Brand): StoredQuote {
  return { ...q, status: "sent", brand: q.brand ?? brand, sentAt: q.sentAt ?? now() };
}

/**
 * The UI sends whole quotations. This takes only what a business may change and keeps the rest, so an
 * old tab can never undo what a client has done.
 */
export async function saveQuote(s: Session, raw: schemas.QuoteInput): Promise<Quote> {
  requireAccess(s, "Editor");
  const input = await storeImages(raw);
  const { quotes } = await getDb();
  if (!(await quotes.findOne({ _id: input.id }, { projection: { _id: 1 } }))) return toQuote(await create(s, input));

  let replies: string[] = [];
  let before: StoredQuote | undefined;
  const wanted = schemas.asEditable(input);
  const saved = await change(input.id, s.business._id, (q) => {
    before = q;
    let next = { ...q };
    const edited = !isDeepStrictEqual(wanted, schemas.asEditable(q));
    const rebranded = q.status !== "draft" && !!input.brand && !isDeepStrictEqual(input.brand, q.brand);

    if (edited || rebranded) {
      if (isLocked(q)) throw new HttpError(409, "The client has already responded, so this quotation is locked. Reload the page to see it.");
      const behind = input.revision <= q.revision || (input.revision > q.revision + 1 && q.editedBy !== s.user.id);
      if (behind) throw new HttpError(409, "This quotation was changed somewhere else. Copy your latest edit, then reload the page.");
      const renewed = q.status === "viewed" && input.status === "sent" && input.validUntil !== q.validUntil;
      next = { ...next, ...wanted, revision: input.revision, editedBy: s.user.id, status: renewed ? "sent" : q.status };
      if (rebranded) next.brand = s.business.brand;
    }

    const log = input.activity.filter((a) => ["edited", "sent", "reminder"].includes(a.kind) && !q.activity.some((x) => x.id === a.id));
    next.activity = [...log.map((a) => ({ ...a, at: now() })), ...q.activity];

    if (q.status === "draft" && input.status === "sent") {
      if (q.removed) throw new HttpError(403, "This quotation was removed for breaking the terms of use.");
      checkReady(next);
      next = markSent(next, s.business.brand);
    }
    if ((input.status === "accepted" || input.status === "declined") && input.status !== q.status) {
      if (q.status !== "sent" && q.status !== "viewed") throw new HttpError(409, "The client has already responded. Reload the page to see it.");
      next.status = input.status;
      // The business is recording this, so it must never look like the client's own signature.
      if (input.status === "accepted") next.acceptance = { name: (q.brand ?? s.business.brand).businessName, at: now(), mode: "manual" };
      next.activity = [entry(input.status, `Marked as ${input.status} by ${s.user.name}`), ...next.activity];
    }

    const added = q.status === "draft" ? [] : input.messages.filter((m) => m.from === "business" && m.text.trim() && !q.messages.some((x) => x.id === m.id));
    replies = added.map((m) => m.text.trim());
    next.messages = [...q.messages, ...added.map((m) => ({ ...m, text: m.text.trim(), author: (q.brand ?? s.business.brand).businessName, at: now() }))];
    next.archived = input.archived;
    if (isDeepStrictEqual(next, q)) return q;
    return { ...next, updatedAt: now() };
  }).catch((e: unknown) => {
    throw isDuplicate(e) ? numberTaken(input.number) : e;
  });

  await releaseImages(before, saved);
  if (replies.length && schemas.sendInput.shape.to.safeParse(saved.client.email).success && canEmail(s))
    sendMailLater({ ...fromBusiness(s, saved), to: saved.client.email, subject: `Reply about quotation ${saved.number}`, text: replies.join("\n\n") });
  return toQuote(saved);
}

export async function removeQuote(s: Session, id: string) {
  requireAccess(s, "Editor");
  const { quotes } = await getDb();
  const mine = { _id: id, businessId: s.business._id };
  const deleted = await quotes.findOneAndDelete({ ...mine, status: { $ne: "accepted" } });
  if (deleted) await removeUnusedImages(imagesIn(deleted));
  else if (await quotes.findOne(mine)) throw new HttpError(409, "Accepted quotations are kept as a record. Archive it instead.");
}

const canEmail = (s: Session) => s.user.emailVerified;

export const fromBusiness = (s: { business: Business; user: { email: string } }, q: StoredQuote) => {
  const brand = q.brand ?? s.business.brand;
  return {
    from: brand.businessName.replace(/[\r\n]/g, " "),
    replyTo: schemas.sendInput.shape.to.safeParse(brand.email).success ? brand.email : s.user.email,
    link: { label: "Open the quotation", url: `${siteUrl()}/q/${q._id}` },
  };
};

/** Emails a quotation. It is marked as sent only once the mail server has taken the email. */
export async function emailQuote(s: Session, id: string, input: SendInput): Promise<Quote> {
  requireAccess(s, "Editor");
  const d = await getDb();
  // Without this, anyone could open an account and use it to send unwanted email.
  if (!canEmail(s) && (await d.platform.findOne({ _id: "platform" }))?.requireEmailVerification)
    throw new HttpError(403, `Confirm your email address first. Open the link we sent to ${s.user.email}, or get a new one at ${siteUrl()}/confirm-email.`);
  const q = await d.quotes.findOne({ _id: id, businessId: s.business._id });
  if (!q) throw new HttpError(404, "This quotation no longer exists.");
  const check = (x: StoredQuote) => {
    if (x.removed) throw new HttpError(403, "This quotation was removed for breaking the terms of use.");
    if (isLocked(x)) throw new HttpError(409, "The client has already responded. Reload the page to see it.");
    if (isExpired({ validUntil: input.validUntil ?? x.validUntil })) throw new HttpError(422, "Choose a valid until date in the future.");
    checkReady(x);
  };
  check(q);
  await limit(`email:${s.business._id}`, 100, 86_400, "You have reached today's limit of 100 emails. Share the link instead, or try again tomorrow.");
  await sendMail({ ...fromBusiness(s, q), to: input.to, subject: input.subject, text: input.message });
  return toQuote(
    await change(id, s.business._id, (x) => {
      check(x);
      const renewed = !!input.validUntil && input.validUntil !== x.validUntil;
      const first = x.status === "draft" || renewed;
      const sent = first ? markSent(x, s.business.brand) : x;
      return {
        ...sent,
        ...(renewed && { validUntil: input.validUntil!, revision: x.revision + 1, editedBy: s.user.id }),
        activity: [entry(first ? "sent" : "reminder", `${first ? "Sent" : "Reminder sent"} to ${input.to}`), ...x.activity],
        updatedAt: now(),
      };
    }),
  );
}

/* ---------- The client's side ---------- */

/** What a client may see. Nothing private leaves the server. */
function toPublic(q: StoredQuote, brand: Brand): Quote {
  return { ...toQuote(q), brand, internalNote: "", activity: [], clientId: "", templateId: undefined, views: 0, archived: false };
}

async function findPublic(id: string) {
  const d = await getDb();
  const quote = await d.quotes.findOne({ _id: id });
  if (!quote || quote.removed) return null;
  const business = await d.businesses.findOne({ _id: quote.businessId });
  if (!business || business.suspended) return null;
  return { quote, business };
}

export async function getPublicQuote(req: Request, id: string): Promise<PublicQuote> {
  await limit(`open:${clientIp(req)}`, 120, 60);
  const found = await findPublic(id);
  const missing = new HttpError(404, "This quotation is not available.");
  if (!found) throw missing;
  const { quote, business } = found;
  // Drafts are private. The business can preview its own.
  if (quote.status === "draft") {
    const session = await getSession(req.headers).catch(() => null);
    if (session?.business._id !== business._id) throw missing;
  }
  const platform = (await (await getDb()).platform.findOne({ _id: "platform" }))!;
  const brand = quote.brand ?? business.brand;
  return { quote: toPublic(quote, brand), brand, platform: { drawnSignatures: platform.drawnSignatures && !isBasic(business.settings.plan), clientMessages: platform.clientMessages } };
}

/** Tells everyone in the business, in the app and by email for those who want it. */
export async function tellBusiness(business: Business, q: StoredQuote, kind: "viewed" | "accepted" | "message" | "expiring", text: string) {
  const d = await getDb();
  const members = await d.members.find({ businessId: business._id, removed: false }).toArray();
  if (!members.length) return;
  await d.notices.insertMany(members.map((m) => ({ _id: uid("no"), userId: m._id, text, href: `/quotes/${q._id}`, at: now(), read: false })));
  const users = await d.users.find({ _id: { $in: members.filter((m) => m.notify[kind]).map((m) => new ObjectId(m._id)) } }).toArray();
  for (const u of users)
    sendMailLater({ to: u.email, subject: text, text: `${text}.\n\n${q.title}`, link: { label: `Open it in ${site.name}`, url: `${siteUrl()}/quotes/${q._id}` } });
}

export async function respond(req: Request, id: string, raw: ClientResponse): Promise<Quote> {
  const ip = clientIp(req);
  await limit(`respond:${id}:${ip}`, 30, 60);
  if (raw.kind === "message") await limit(`ask:${id}`, 20, 3600, "You have sent many questions. Wait for a reply, or contact the business directly.");
  if (raw.kind === "report") await limit(`report:${id}:${ip}`, 3, 3600);
  const d = await getDb();
  const found = await findPublic(id);
  if (!found || found.quote.status === "draft") throw new HttpError(404, "This quotation is no longer available.");
  const { business } = found;
  const platform = (await d.platform.findOne({ _id: "platform" }))!;
  if (raw.kind === "message" && !platform.clientMessages) throw new HttpError(403, "Questions are turned off. Contact the business directly.");
  if (raw.kind === "accept" && raw.mode === "drawn" && (!platform.drawnSignatures || isBasic(business.settings.plan))) throw new HttpError(403, "Type your name to sign.");
  if (raw.kind === "accept" && raw.mode === "drawn" && !raw.signature) throw new HttpError(422, "Draw your signature first.");
  const r = await storeImages(raw);

  let news: { kind: "viewed" | "accepted" | "message"; text: string } | null = null;
  const saved = await change(id, null, (q) => {
    const who = q.client.name || q.client.company || "The client";
    news = null;
    const open = () => {
      if (q.removed) throw new HttpError(404, "This quotation is no longer available.");
      if ((q.status !== "sent" && q.status !== "viewed") || isExpired(q)) throw new HttpError(410, "This quotation is no longer open for a response.");
    };
    switch (r.kind) {
      case "viewed": {
        const next = { ...q, views: q.views + 1 };
        if (q.status !== "sent" || isExpired(q)) return next;
        news = { kind: "viewed", text: `${who} opened ${q.number}` };
        return { ...next, status: "viewed", activity: [entry("viewed", `${who} opened the quotation`), ...q.activity], updatedAt: now() };
      }
      case "accept": {
        open();
        const items = q.items.map((i) => (i.optional ? { ...i, selected: r.optionalItemIds.includes(i.id) } : i));
        const { total } = totals({ ...q, items });
        if (r.revision !== q.revision || r.total !== total) throw new HttpError(409, "This quotation changed while you were reading it.");
        news = { kind: "accepted", text: `${r.name} accepted ${q.number}` };
        return {
          ...q,
          items,
          status: "accepted",
          brand: q.brand ?? business.brand,
          acceptance: { name: r.name, at: now(), mode: r.mode, ...(r.mode === "drawn" && { signature: r.signature }) },
          evidence: { total, revision: q.revision, ip, userAgent: (req.headers.get("user-agent") ?? "").slice(0, 500) },
          activity: [entry("accepted", `${r.name} accepted and signed`), ...q.activity],
          updatedAt: now(),
        };
      }
      case "decline":
        open();
        news = { kind: "accepted", text: `${who} declined ${q.number}` };
        return { ...q, status: "declined", declineReason: r.reason, activity: [entry("declined", `${who} declined`), ...q.activity], updatedAt: now() };
      case "message":
        open();
        news = { kind: "message", text: `${who} asked a question on ${q.number}` };
        return {
          ...q,
          messages: [...q.messages, { id: uid("ms"), from: "client", author: who, text: r.text, at: now() }],
          activity: [entry("message", `${who} asked a question`), ...q.activity],
          updatedAt: now(),
        };
      case "report":
        return q;
    }
  });

  if (r.kind === "report") {
    const owner = await d.members.findOne({ businessId: business._id, access: "Owner" });
    const user = owner && (await d.users.findOne({ _id: new ObjectId(owner._id) }));
    await d.reports.insertOne({
      _id: uid("rp"), quoteId: id, quoteNumber: saved.number, business: business.brand.businessName, ownerEmail: user?.email ?? "",
      reason: r.reason, detail: r.detail, reportedBy: saved.client.email || "Someone with the link", status: "open", at: now(),
    });
  }
  const told = news as { kind: "viewed" | "accepted" | "message"; text: string } | null;
  if (told) await tellBusiness(business, saved, told.kind, told.text);
  return toPublic(saved, saved.brand ?? business.brand);
}
