import "server-only";
import { isDeepStrictEqual } from "node:util";
import { ObjectId, type Collection } from "mongodb";
import type { ZodType } from "zod";
import type { Scope } from "@/lib/api/types";
import { describeChange } from "@/lib/audit";
import { formatDate } from "@/lib/dates";
import { isBasic } from "@/lib/features";
import { site } from "@/lib/site";
import type { AdminUser, CollectionName, Database, Metrics, Payment, RecordName, Settings, TeamMember, Template, Ticket } from "@/lib/types";
import { uid } from "@/lib/utils";
import { getAuth } from "./auth";
import { billingOf, refundPayment } from "./billing";
import { getDb, withId, type AuthUser, type Business, type Db, type StoredPayment } from "./db";
import { siteUrl } from "./env";
import { imagesIn, releaseImages, removeUnusedImages, storeImages } from "./files";
import { HttpError, isDuplicate, limit, readBody } from "./http";
import { invite } from "./invitations";
import { sendMailLater } from "./mail";
import { plansOf } from "./plans";
import { deleteFor } from "./privacy";
import { removeQuote, saveQuote, toQuote } from "./quotes";
import * as schemas from "./schemas";
import { requireAccess, requireAdmin, requireSession, type Session, type User } from "./session";

const now = () => new Date().toISOString();
const objectId = (id: string) => (ObjectId.isValid(id) ? new ObjectId(id) : null);
const missing = () => new HttpError(404, "This no longer exists. Reload the page.");

/* ---------- Loading ---------- */

const settingsOf = (user: User, s: Pick<Session, "member" | "business">): Settings => ({
  ...s.business.settings, fullName: user.name, email: user.email, role: s.member.jobTitle, notify: s.member.notify,
});

/** Removes the fields only the server uses. */
function toTemplate(t: Template & { businessId?: unknown }): Template {
  const { businessId: _, ...rest } = t;
  return rest;
}
function toTicket(t: Ticket & { userId?: unknown }): Ticket {
  const { userId: _, ...rest } = t;
  return rest;
}

/** People who opened the checkout and left are not payments. */
const settled = { status: { $nin: ["pending" as const, "abandoned" as const] } };
const toPayment = ({ _id: id, userName, plan, amount, method, status, at, disputed }: StoredPayment): Payment => ({
  id, userName, plan, amount, method, at, disputed, status: status as Payment["status"],
});

async function teamOf(d: Db, businessId: string): Promise<TeamMember[]> {
  const [members, invited] = await Promise.all([
    d.members.find({ businessId, removed: false }).toArray(),
    d.invitations.find({ businessId, claimedAt: null, expiresAt: { $gt: new Date() } }).toArray(),
  ]);
  const users = await d.users.find({ _id: { $in: members.map((m) => new ObjectId(m._id)) } }).toArray();
  const team = members.flatMap((m): TeamMember[] => {
    const u = users.find((x) => x._id.toHexString() === m._id);
    return u ? [{ id: m.teamId, name: u.name, email: u.email, role: m.access, status: "active" }] : [];
  });
  return [
    ...team.sort((a, b) => Number(b.role === "Owner") - Number(a.role === "Owner")),
    ...invited.map((i): TeamMember => ({ id: i.publicId, name: "", email: i.email, role: i.access ?? "Viewer", status: "invited" })),
  ];
}

async function platformOf(d: Db) {
  const { _id: _, ...platform } = (await d.platform.findOne({ _id: "platform" }))!;
  return platform;
}


async function loadApp(s: Session): Promise<Partial<Database>> {
  const d = await getDb();
  const businessId = s.business._id;
  const plan = s.business.settings.plan;
  const [quotes, clients, catalogue, templates, team, notices, tickets, announcements, plans, platform] = await Promise.all([
    d.quotes.find({ businessId }).sort({ createdAt: -1 }).toArray(),
    d.clients.find({ businessId }, { projection: { businessId: 0 } }).toArray(),
    d.catalogue.find({ businessId }, { projection: { businessId: 0 } }).toArray(),
    d.templates.find({ $or: [{ businessId }, { businessId: null, published: true }] }).toArray(),
    teamOf(d, businessId),
    d.notices.find({ userId: s.user.id }, { projection: { userId: 0 } }).sort({ at: -1 }).limit(100).toArray(),
    d.tickets.find({ userId: s.user.id }).sort({ createdAt: -1 }).toArray(),
    d.announcements.find({ live: true, audience: { $in: ["everyone", plan] } }).sort({ createdAt: -1 }).toArray(),
    plansOf(d),
    platformOf(d),
  ]);
  return {
    quotes: quotes.map(toQuote),
    clients: clients.map((x) => withId(x)),
    // Items saved before prices had a currency were in the default one.
    catalogue: catalogue.map((x) => ({ ...withId(x), currency: x.currency ?? s.business.settings.currency })),
    templates: templates.map((t) => toTemplate(withId(t))),
    team,
    notices: notices.map((n) => withId(n)),
    tickets: tickets.map((t) => toTicket(withId(t))),
    announcements: announcements.map((a) => withId(a)),
    plans,
    brand: s.business.brand,
    settings: settingsOf(s.user, s),
    platform,
    me: { name: s.user.name, admin: s.user.admin, access: s.member.access },
    billing: s.member.access === "Owner" ? billingOf(s.business) : null,
  };
}

function adminUser(u: AuthUser, b: Business | undefined, owner: boolean, quotes: number, seen: Date | undefined): AdminUser {
  return {
    id: u._id.toHexString(), name: u.name, email: u.email, business: b?.brand.businessName ?? u.businessName ?? "", country: b?.country || "Not given",
    plan: b?.settings.plan ?? "free", status: u.suspended ? "suspended" : "active", quotes, joinedAt: u.createdAt.toISOString(),
    lastSeenAt: (seen ?? u.createdAt).toISOString(), note: owner ? (b?.staffNote ?? "") : "",
  };
}

async function usersFor(d: Db): Promise<AdminUser[]> {
  const [users, members, businesses, counts, seen, invited] = await Promise.all([
    d.users.find().sort({ createdAt: -1 }).toArray(),
    d.members.find().toArray(),
    d.businesses.find({}, { projection: { "brand.logo": 0 } }).toArray(),
    d.quotes.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$businessId", n: { $sum: 1 } } }]).toArray(),
    d.sessions.aggregate<{ _id: ObjectId; at: Date }>([{ $group: { _id: "$userId", at: { $max: "$updatedAt" } } }]).toArray(),
    d.invitations.find({ businessId: null, claimedAt: null, expiresAt: { $gt: new Date() } }).toArray(),
  ]);
  const memberOf = new Map(members.map((m) => [m._id, m]));
  const business = new Map(businesses.map((b) => [b._id, b]));
  const count = new Map(counts.map((c) => [c._id, c.n]));
  const last = new Map(seen.map((x) => [x._id.toHexString(), x.at]));
  return [
    ...invited.map((i): AdminUser => ({
      id: i.publicId, name: i.name, email: i.email, business: i.business, country: i.country, plan: i.plan, status: "invited", quotes: 0,
      joinedAt: i.createdAt, lastSeenAt: i.createdAt, note: "",
    })),
    ...users.map((u) => {
      const id = u._id.toHexString();
      const m = memberOf.get(id);
      return adminUser(u, business.get(m?.businessId ?? ""), m?.access === "Owner", count.get(m?.businessId ?? "") ?? 0, last.get(id));
    }),
  ];
}

async function metricsFor(d: Db): Promise<Metrics> {
  const DAY = 86_400_000;
  const month = new Date(Date.now() - 30 * DAY);
  const [totalUsers, newUsers, quotesSent, paid] = await Promise.all([
    d.users.countDocuments(),
    d.users.countDocuments({ createdAt: { $gte: month } }),
    d.quotes.countDocuments({ sentAt: { $gte: month.toISOString() } }),
    d.payments.find({ status: "paid", at: { $gte: month.toISOString() } }).toArray(),
  ]);
  const weekly = await Promise.all(
    [7, 6, 5, 4, 3, 2, 1, 0].map(async (back) => {
      const to = new Date(Date.now() - back * 7 * DAY);
      const from = new Date(to.getTime() - 7 * DAY);
      const [signups, quotes] = await Promise.all([
        d.users.countDocuments({ createdAt: { $gte: from, $lt: to } }),
        d.quotes.countDocuments({ sentAt: { $gte: from.toISOString(), $lt: to.toISOString() } }),
      ]);
      return { label: formatDate(from.toISOString()).replace(/ \d{4}$/, ""), signups, quotes };
    }),
  );
  return { totalUsers, newUsers, quotesSent, revenue: paid.reduce((sum, p) => sum + p.amount, 0), weekly };
}

async function loadAdmin(user: User): Promise<Partial<Database>> {
  const d = await getDb();
  const [templates, users, payments, reports, tickets, audit, announcements, plans, platform, metrics] = await Promise.all([
    d.templates.find({ businessId: null }).toArray(),
    usersFor(d),
    d.payments.find(settled).sort({ at: -1 }).limit(1000).toArray(),
    d.reports.find({}, { projection: { quoteId: 0 } }).sort({ at: -1 }).toArray(),
    d.tickets.find().sort({ createdAt: -1 }).toArray(),
    d.audit.find().sort({ at: -1 }).limit(1000).toArray(),
    d.announcements.find().sort({ createdAt: -1 }).toArray(),
    plansOf(d),
    platformOf(d),
    metricsFor(d),
  ]);
  return {
    templates: templates.map((t) => toTemplate(withId(t))),
    users,
    payments: payments.map(toPayment),
    reports: reports.map((x) => withId(x)),
    tickets: tickets.map((t) => toTicket(withId(t))),
    audit: audit.map((x) => withId(x)),
    announcements: announcements.map((x) => withId(x)),
    plans,
    platform,
    metrics,
    me: { name: user.name, admin: true, access: "Owner" },
  };
}

export const load = async (headers: Headers, scope: Scope) =>
  scope === "admin" ? loadAdmin(await requireAdmin(headers)) : loadApp(await requireSession(headers));

/* ---------- Saving ---------- */

async function audit(user: User, name: CollectionName | RecordName, before: unknown, after: unknown) {
  const entry = describeChange(name, before, after);
  if (entry) await (await getDb()).audit.insertOne({ _id: uid("au"), ...entry, actor: user.name, at: now() });
}

/** Read-only while an admin has maintenance mode on. */
async function checkMaintenance(user: User) {
  if (!user.admin && (await (await getDb()).platform.findOne({ _id: "platform" }))?.maintenance)
    throw new HttpError(503, "We are doing some maintenance. You can read everything, and save again shortly.");
}

/** Creates or replaces a record that belongs to one business. */
async function putOwned<T extends { id: string }>(name: "clients" | "catalogue" | "templates", item: T, businessId: string | null) {
  const c = (await getDb())[name] as unknown as Collection<{ _id: string; businessId: string | null }>;
  const { id, ...rest } = item;
  const doc = { ...rest, businessId };
  // Finding by both fields means another business's record is never touched. Its id then fails as a duplicate.
  const done = await c.replaceOne({ _id: id, businessId }, doc);
  if (!done.matchedCount) {
    if (!schemas.newId.test(id)) throw missing();
    await c.insertOne({ _id: id, ...doc });
  }
  return item;
}

type Handler = { save: (req: Request, id: string) => Promise<unknown>; remove?: (req: Request, id: string) => Promise<unknown> };

/** Reads a record and checks that it is the one named in the address. */
async function body<T extends { id: string }>(req: Request, id: string, schema: ZodType<T>) {
  const item = await readBody(req, schema);
  if (item.id !== id) throw new HttpError(400, "The address and the record do not match.");
  return item;
}

async function editor(req: Request) {
  const s = await requireSession(req.headers);
  requireAccess(s, "Editor");
  await checkMaintenance(s.user);
  return s;
}

const simple = (name: "clients" | "catalogue", schema: ZodType<{ id: string }>): Handler => ({
  async save(req, id) {
    const s = await editor(req);
    return putOwned(name, await body(req, id, schema), s.business._id);
  },
  async remove(req, id) {
    const s = await editor(req);
    const d = await getDb();
    await (d[name] as unknown as Collection<{ _id: string; businessId: string }>).deleteOne({ _id: id, businessId: s.business._id });
  },
});

const collections: Partial<Record<CollectionName, Handler>> = {
  quotes: {
    async save(req, id) {
      const s = await editor(req);
      return saveQuote(s, await body(req, id, schemas.quote));
    },
    async remove(req, id) {
      await removeQuote(await editor(req), id);
    },
  },

  clients: simple("clients", schemas.client),
  catalogue: simple("catalogue", schemas.catalogueItem),

  templates: {
    async save(req, id) {
      const d = await getDb();
      const user = (await requireSession(req.headers)).user;
      const input = await storeImages(await body(req, id, schemas.template));
      const before = await d.templates.findOne({ _id: id });
      if (input.own) {
        const s = await editor(req);
        if (!before && isBasic(s.business.settings.plan)) throw new HttpError(403, "Saving your own templates is part of Pro. Choose a plan in Settings.");
        const mine: Template = { ...input, tier: "free", featured: false, published: true, uses: before?.uses ?? 0, updatedAt: now() };
        const saved = await putOwned("templates", mine, s.business._id);
        // Another business's template never gets this far, because saving it fails.
        await releaseImages(before, saved);
        return saved;
      }
      if (!user.admin) throw new HttpError(403, "Only admins can change the template library.");
      const shared: Template = { ...input, uses: before?.uses ?? 0, updatedAt: now() };
      await putOwned("templates", shared, null);
      await releaseImages(before, shared);
      await audit(user, "templates", before ?? undefined, shared);
      return shared;
    },
    async remove(req, id) {
      const d = await getDb();
      const before = await d.templates.findOne({ _id: id });
      if (!before) return;
      if (before.businessId) {
        const s = await editor(req);
        const { deletedCount } = await d.templates.deleteOne({ _id: id, businessId: s.business._id });
        if (deletedCount) await removeUnusedImages(imagesIn(before));
        return;
      }
      const user = await requireAdmin(req.headers);
      if (id === "tpl_blank") throw new HttpError(409, "New quotations start from this template, so it cannot be deleted. Hide it instead.");
      await d.templates.deleteOne({ _id: id, businessId: null });
      await removeUnusedImages(imagesIn(before));
      await audit(user, "templates", before, undefined);
    },
  },

  team: {
    async save(req, id) {
      const s = await requireSession(req.headers);
      requireAccess(s, "Owner");
      await checkMaintenance(s.user);
      const input = await body(req, id, schemas.teamMember);
      if (input.role === "Owner") throw new HttpError(403, "A business has one owner.");
      const d = await getDb();
      const businessId = s.business._id;
      const access = { $set: { access: input.role } };
      const member = await d.members.findOneAndUpdate({ teamId: id, businessId, access: { $ne: "Owner" }, removed: false }, access);
      if (member) return;
      const invited = await d.invitations.findOneAndUpdate({ publicId: id, businessId, claimedAt: null }, access);
      if (invited) return;
      if (!schemas.newId.test(id)) throw missing();
      const [team, plan] = await Promise.all([teamOf(d, businessId), d.plans.findOne({ _id: s.business.settings.plan })]);
      if (team.some((t) => t.email === input.email)) throw new HttpError(409, "That person is already on your team.");
      if (plan && team.length >= plan.seats) throw new HttpError(403, "All seats on your plan are in use.");
      await limit(`invite:${businessId}`, 30, 86_400, "You have sent many invitations today. Try again tomorrow.");
      await invite(
        { publicId: id, businessId, access: input.role, email: input.email, name: "", business: s.business.brand.businessName, country: "", plan: "free" },
        s.user.name,
      );
    },
    async remove(req, id) {
      const s = await requireSession(req.headers);
      requireAccess(s, "Owner");
      const d = await getDb();
      const member = await d.members.findOneAndUpdate(
        { teamId: id, businessId: s.business._id, access: { $ne: "Owner" } },
        { $set: { removed: true } },
      );
      if (member) await d.sessions.deleteMany({ userId: new ObjectId(member._id) });
      else await d.invitations.deleteOne({ publicId: id, businessId: s.business._id });
    },
  },

  notices: {
    async save(req, id) {
      const s = await requireSession(req.headers);
      const { read } = await readBody(req, schemas.notice);
      await (await getDb()).notices.updateOne({ _id: id, userId: s.user.id }, { $set: { read } });
    },
  },

  tickets: {
    async save(req, id) {
      const s = await requireSession(req.headers);
      const input = await body(req, id, schemas.ticket);
      const { tickets, users } = await getDb();
      const before = await tickets.findOne({ _id: id });
      if (!before) {
        if (!/^TK-[A-Z2-9]{10}$/.test(id)) throw missing();
        await limit(`ticket:${s.user.id}`, 10, 86_400, "You have sent many requests today. Add to an open one instead.");
        const first = { id: "1", from: "user" as const, author: s.user.name, text: input.messages[0].text, at: now() };
        const { id: _, ...rest } = input;
        const doc = { ...rest, userName: s.user.name, userEmail: s.user.email, priority: s.business.settings.plan === "business" ? "urgent" as const : "normal" as const, status: "open" as const, messages: [first], createdAt: now() };
        await tickets.insertOne({ _id: id, userId: s.user.id, ...doc });
        return { id, ...doc };
      }
      const mine = before.userId === s.user.id;
      if (!mine && !s.user.admin) throw missing();
      const added = input.messages
        .filter((m) => !before.messages.some((x) => x.id === m.id) && (m.from === "admin" ? s.user.admin : mine))
        .map((m) => ({ ...m, author: s.user.name, at: now() }));
      const answered = added.some((m) => m.from === "admin");
      const status = added.length ? (answered ? "waiting" : "open") : s.user.admin ? input.status : before.status;
      const after = await tickets.findOneAndUpdate(
        { _id: id },
        { $push: { messages: { $each: added } }, $set: { status, ...(s.user.admin && { priority: input.priority }) } },
        { returnDocument: "after" },
      );
      if (!after) throw missing();
      if (s.user.admin) await audit(s.user, "tickets", withId(before), withId(after));
      const user = answered ? await users.findOne({ _id: new ObjectId(before.userId) }) : null;
      if (user)
        sendMailLater({
          to: user.email,
          subject: `Reply to your request: ${before.subject}`,
          text: added.map((m) => m.text).join("\n\n"),
          link: { label: "Open the conversation", url: `${siteUrl()}/help` },
        });
      return toTicket(withId(after));
    },
  },

  users: {
    async save(req, id) {
      const admin = await requireAdmin(req.headers);
      const input = await body(req, id, schemas.adminUser);
      const d = await getDb();
      const _id = objectId(id);
      const user = _id && (await d.users.findOne({ _id }));
      if (!user) {
        if (!schemas.newId.test(id)) throw missing();
        if (await d.invitations.findOne({ publicId: id })) throw new HttpError(409, "This person has not accepted their invitation yet.");
        if (await d.users.findOne({ email: input.email })) throw new HttpError(409, "There is already an account with this email.");
        await invite(
          { publicId: id, businessId: null, access: null, email: input.email, name: input.name, business: input.business, country: input.country, plan: input.plan },
          `The ${site.name} team`,
        );
        await audit(admin, "users", undefined, input);
        return { ...input, status: "invited" };
      }
      const before = (await usersFor(d)).find((u) => u.id === id)!;
      const suspended = input.status === "suspended";
      if (suspended && user.role === "admin") throw new HttpError(403, "Admins cannot be suspended.");
      const member = await d.members.findOne({ _id: id });
      const business = member?.access === "Owner" ? await d.businesses.findOne({ _id: member.businessId }) : null;
      const newPlan = input.plan !== before.plan;
      // Also protects a payment that arrived after the admin opened this screen.
      if (newPlan && business?.billing && !business.billing.trial)
        throw new HttpError(409, "This customer pays for their plan. They can change it in Settings, or you can refund their payment. Reload the page to see their plan.");
      await d.users.updateOne({ _id: user._id }, { $set: { suspended } });
      if (suspended) await d.sessions.deleteMany({ userId: user._id });
      if (member?.access === "Owner")
        await d.businesses.updateOne({ _id: member.businessId }, { $set: { suspended, staffNote: input.note, ...(newPlan && { "settings.plan": input.plan }) }, ...(newPlan && { $unset: { billing: "" } }) });
      else if (member && (input.plan !== before.plan || input.note !== before.note))
        throw new HttpError(409, "Change the plan and note on the owner of this business.");
      const after = (await usersFor(d)).find((u) => u.id === id)!;
      await audit(admin, "users", before, after);
      return after;
    },
    async remove(req, id) {
      const admin = await requireAdmin(req.headers);
      const d = await getDb();
      const { deletedCount } = await d.invitations.deleteOne({ publicId: id, businessId: null });
      if (!deletedCount) await deleteFor(id);
      // The log must not keep the name of someone who asked to be forgotten.
      await audit(admin, "users", { id }, undefined);
    },
  },

  reports: {
    async save(req, id) {
      const admin = await requireAdmin(req.headers);
      const { status } = await readBody(req, schemas.report);
      const d = await getDb();
      const before = await d.reports.findOneAndUpdate({ _id: id }, { $set: { status } });
      if (!before) throw missing();
      const { quoteId, ...report } = before;
      if (status === "removed" && before.status !== "removed") {
        const quote = await d.quotes.findOneAndUpdate({ _id: quoteId }, { $set: { removed: true }, $inc: { version: 1 } });
        const members = quote ? await d.members.find({ businessId: quote.businessId, removed: false }).toArray() : [];
        const text = `${before.quoteNumber} was removed for breaking the terms of use. Its client link no longer works.`;
        if (members.length) await d.notices.insertMany(members.map((m) => ({ _id: uid("no"), userId: m._id, text, href: "/help", at: now(), read: false })));
      }
      await audit(admin, "reports", before, { ...before, status });
      return withId({ ...report, status });
    },
  },

  payments: {
    async save(req, id) {
      const admin = await requireAdmin(req.headers);
      await readBody(req, schemas.refundRequest);
      const { payments } = await getDb();
      const before = await payments.findOne({ _id: id });
      if (!before) throw missing();
      await refundPayment(id);
      const after = toPayment((await payments.findOne({ _id: id }))!);
      await audit(admin, "payments", toPayment(before), after);
      return after;
    },
  },

  announcements: {
    async save(req, id) {
      const admin = await requireAdmin(req.headers);
      const { id: _, ...rest } = await body(req, id, schemas.announcement);
      const { announcements } = await getDb();
      const before = await announcements.findOne({ _id: id });
      if (!before && !schemas.newId.test(id)) throw missing();
      await announcements.replaceOne({ _id: id }, rest, { upsert: true });
      await audit(admin, "announcements", before ?? undefined, rest);
    },
    async remove(req, id) {
      const admin = await requireAdmin(req.headers);
      const before = await (await getDb()).announcements.findOneAndDelete({ _id: id });
      if (before) await audit(admin, "announcements", before, undefined);
    },
  },

  plans: {
    async save(req, id) {
      const admin = await requireAdmin(req.headers);
      const { id: planId, ...rest } = await body(req, id, schemas.planInput);
      const { plans } = await getDb();
      await plans.replaceOne({ _id: planId }, rest);
      await audit(admin, "plans", undefined, rest);
    },
  },
};

async function saveSettings(req: Request) {
  const s = await requireSession(req.headers);
  await checkMaintenance(s.user);
  const input = await readBody(req, schemas.settings);
  const d = await getDb();
  const { fullName, email, role, notify, plan: _plan, ...shared } = input;
  const { plan: _current, ...current } = s.business.settings;
  if (!isDeepStrictEqual(shared, current)) {
    requireAccess(s, "Owner");
    // The plan changes only through a payment or an admin.
    await d.businesses.updateOne({ _id: s.business._id }, { $set: Object.fromEntries(Object.entries(shared).map(([k, v]) => [`settings.${k}`, v])) });
  }
  await d.members.updateOne({ _id: s.user.id }, { $set: { jobTitle: role, notify } });
  if (fullName !== s.user.name) await getAuth().api.updateUser({ headers: req.headers, body: { name: fullName } });
  if (email !== s.user.email.toLowerCase()) {
    await limit(`change-email:${s.user.id}`, 5, 3600);
    await getAuth().api.changeEmail({ headers: req.headers, body: { newEmail: email } });
  }
  // The old address stays until the link sent to the new one is used, and the reply says so.
  const [business, member] = await Promise.all([d.businesses.findOne({ _id: s.business._id }), d.members.findOne({ _id: s.user.id })]);
  return settingsOf({ ...s.user, name: fullName }, { business: business!, member: member! });
}

const records: Partial<Record<RecordName, (req: Request) => Promise<unknown>>> = {
  async brand(req) {
    const s = await requireSession(req.headers);
    requireAccess(s, "Owner");
    await checkMaintenance(s.user);
    const brand = await storeImages(await readBody(req, schemas.brand));
    await (await getDb()).businesses.updateOne({ _id: s.business._id }, { $set: { brand } });
    await releaseImages(s.business.brand, brand);
    return brand;
  },
  settings: saveSettings,
  async platform(req) {
    const admin = await requireAdmin(req.headers);
    const input = await readBody(req, schemas.platform);
    await (await getDb()).platform.updateOne({ _id: "platform" }, { $set: input });
    await audit(admin, "platform", undefined, input);
    return input;
  },
};

const unknown = () => new HttpError(404, "There is nothing at this address.");
const own = <T extends object>(o: T, key: string) => (Object.hasOwn(o, key) ? o[key as keyof T] : undefined);

export async function saveItem(req: Request, name: string, id: string): Promise<unknown> {
  const handler = own(collections, name);
  if (!handler) throw unknown();
  try {
    return await handler.save(req, id);
  } catch (e) {
    throw isDuplicate(e) ? new HttpError(409, "This could not be saved. Reload the page and try again.") : e;
  }
}

export async function removeItem(req: Request, name: string, id: string) {
  const handler = own(collections, name);
  if (!handler?.remove) throw unknown();
  return handler.remove(req, id);
}

export async function saveRecord(req: Request, name: string) {
  const handler = own(records, name);
  if (!handler) throw unknown();
  return handler(req);
}
