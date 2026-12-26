import "server-only";
import { ObjectId } from "mongodb";
import { formatMoney } from "@/lib/money";
import { site } from "@/lib/site";
import { getAuth } from "./auth";
import { billingOf } from "./billing";
import { getDb, withId, type AuthUser } from "./db";
import { imagesIn, removeUnusedImages } from "./files";
import { HttpError, limit } from "./http";
import { sendMailLater } from "./mail";
import { toQuote } from "./quotes";
import { requireAdmin, requireUser } from "./session";

async function find(id: string) {
  const d = await getDb();
  const user = ObjectId.isValid(id) ? await d.users.findOne({ _id: new ObjectId(id) }) : null;
  if (!user) throw new HttpError(404, "This account no longer exists.");
  const member = await d.members.findOne({ _id: id });
  const owned = member?.access === "Owner" ? await d.businesses.findOne({ _id: member.businessId }) : null;
  return { d, user, member, owned };
}

/* ---------- Export ---------- */

/** Writes the file piece by piece, because a business with many quotations would not fit in one reply. */
async function* write(id: string): AsyncGenerator<string> {
  const { d, user, member, owned } = await find(id);
  const images = new Set<string>();
  const json = (v: unknown) => {
    imagesIn(v).forEach((x) => images.add(x));
    return JSON.stringify(v);
  };
  async function* list<T>(name: string, items: AsyncIterable<T>, show: (x: T) => unknown) {
    yield `,\n"${name}":[`;
    let first = true;
    for await (const x of items) {
      yield `${first ? "" : ","}\n${json(show(x))}`;
      first = false;
    }
    yield "]";
  }
  const sessions = await d.sessions.find({ userId: user._id }).toArray();
  yield `{"exportedAt":${json(new Date())}`;
  yield `,\n"account":${json({
    name: user.name, email: user.email, emailConfirmed: user.emailVerified, createdAt: user.createdAt, termsVersion: user.termsVersion, termsAcceptedAt: user.termsAcceptedAt,
    jobTitle: member?.jobTitle, teamRole: member?.access, notifications: member?.notify,
    signIns: sessions.map((s) => ({ at: s.createdAt, lastUsedAt: s.updatedAt, ipAddress: s.ipAddress, browser: s.userAgent })),
  })}`;
  yield* list("notices", d.notices.find({ userId: id }, { projection: { userId: 0 } }), withId);
  yield* list("supportRequests", d.tickets.find({ userId: id }, { projection: { userId: 0 } }), withId);
  // The business's records belong to its owner, so other team members get only their own details.
  if (owned) {
    const mine = { businessId: owned._id };
    yield `,\n"business":${json({ createdAt: owned.createdAt, country: owned.country, brand: owned.brand, settings: owned.settings, billing: billingOf(owned) })}`;
    yield* list("payments", d.payments.find({ ...mine, status: { $nin: ["pending", "abandoned"] } }), ({ _id, plan, amount, method, status, at }) => ({ id: _id, plan, amount, method, status, at }));
    yield* list("clients", d.clients.find(mine, { projection: { businessId: 0 } }), withId);
    yield* list("catalogue", d.catalogue.find(mine, { projection: { businessId: 0 } }), withId);
    yield* list("templates", d.templates.find(mine, { projection: { businessId: 0 } }), withId);
    yield* list("quotations", d.quotes.find(mine), (q) => ({ ...toQuote(q), signatureEvidence: q.evidence }));
  }
  yield `,\n"images":{`;
  let first = true;
  for (const image of images) {
    const file = await d.files.findOne({ _id: image });
    if (!file) continue;
    yield `${first ? "" : ","}\n"/api/files/${image}":"data:${file.type};base64,${Buffer.from(file.data.buffer).toString("base64")}"`;
    first = false;
  }
  yield "}\n}\n";
}

async function download(id: string) {
  await find(id); // Fails here, while an error can still be shown.
  const text = write(id);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await text.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value));
    },
    cancel: () => void text.return(undefined),
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/json", "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${site.name.toLowerCase()}-data.json"`,
    },
  });
}

/** For someone's own data. People removed from a team can use it too. */
export async function exportOwn(req: Request) {
  const user = await requireUser(req.headers);
  await limit(`export:${user.id}`, 10, 3600);
  return download(user.id);
}

export async function exportFor(req: Request, id: string) {
  await requireAdmin(req.headers);
  return download(id);
}

/* ---------- Delete ---------- */

/**
 * Deletes a person and, if they own a business, everything in it. Payments stay, without a name, because
 * the law asks for them. It all happens or none of it does.
 */
async function erase(id: string): Promise<AuthUser> {
  const { d, user, owned } = await find(id);
  if (user.role === "admin") throw new HttpError(403, "This person is an admin. Take away their admin rights first. The README says how.");
  const images = new Set<string>();
  let team: string[] = [];
  const session = d.client.startSession();
  try {
    await session.withTransaction(async () => {
      const tx = { session };
      images.clear();
      team = [];
      if (owned) {
        const mine = { businessId: owned._id };
        imagesIn(owned.brand).forEach((x) => images.add(x));
        for (const c of [d.quotes, d.templates]) for await (const x of c.find(mine as never, tx)) imagesIn(x).forEach((i) => images.add(i));
        const quoteIds = (await d.quotes.find(mine, { ...tx, projection: { _id: 1 } }).toArray()).map((q) => q._id);
        await d.reports.updateMany({ quoteId: { $in: quoteIds } }, { $set: { ownerEmail: "", reportedBy: "", business: "Deleted account" } }, tx);
        await d.payments.updateMany(mine, { $set: { userName: "Deleted account" } }, tx);
        team = (await d.members.find({ ...mine, _id: { $ne: id }, removed: false }, tx).toArray()).map((m) => m._id);
        await d.quotes.deleteMany(mine, tx);
        await d.clients.deleteMany(mine, tx);
        await d.catalogue.deleteMany(mine, tx);
        await d.templates.deleteMany(mine, tx);
        await d.invitations.deleteMany(mine, tx);
        // The others keep their own accounts, and start with an empty business if they sign in again.
        await d.members.deleteMany(mine, tx);
        await d.businesses.deleteOne({ _id: owned._id }, tx);
      }
      await d.members.deleteOne({ _id: id }, tx);
      await d.notices.deleteMany({ userId: id }, tx);
      await d.tickets.deleteMany({ userId: id }, tx);
      await d.invitations.deleteMany({ email: user.email }, tx);
      // The admin log keeps what was done, but not to whom.
      const names = [user.email, owned?.brand.businessName].filter((x): x is string => !!x);
      await d.audit.updateMany({ area: "Users", target: { $in: names } }, { $set: { target: "Deleted account" } }, tx);
      await d.db.collection("verification").deleteMany({ value: id }, tx);
      await d.sessions.deleteMany({ userId: user._id }, tx);
      await d.accounts.deleteMany({ userId: user._id }, tx);
      await d.users.deleteOne({ _id: user._id }, tx);
    });
  } finally {
    await session.endSession();
  }
  await removeUnusedImages([...images]);
  sendMailLater({
    to: user.email,
    subject: `Your ${site.name} account was deleted`,
    text: `Your account${owned ? `, ${owned.brand.businessName} and all its quotations and clients are` : " is"} gone from ${site.name}. Copies in our backups are overwritten in time.${owned?.billing && !owned.billing.trial ? ` Your plan has ended, and we will not charge you again. You last paid ${formatMoney(owned.billing.price)} a month.` : ""}\n\nIf you did not ask for this, write to ${site.supportEmail} straight away.`,
  });
  for (const other of team) {
    const u = await d.users.findOne({ _id: new ObjectId(other) });
    if (u)
      sendMailLater({ to: u.email, subject: `${owned!.brand.businessName} has left ${site.name}`, text: `The owner of ${owned!.brand.businessName} deleted the business, so its quotations are no longer available. Your own account still works.` });
  }
  return user;
}

/** The password is asked for again, so an unlocked laptop is not enough. */
export async function deleteOwn(req: Request, password: string) {
  const user = await requireUser(req.headers);
  await limit(`delete:${user.id}`, 5, 900);
  try {
    await getAuth().api.verifyPassword({ headers: req.headers, body: { password } });
  } catch {
    throw new HttpError(422, "That password is not right.");
  }
  await erase(user.id);
}

/** For requests that arrive by email. */
export const deleteFor = (id: string) => erase(id);
