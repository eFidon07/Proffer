import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import type { Invitation } from "@/lib/api/auth";
import { site } from "@/lib/site";
import { getAuth, handleAuth } from "./auth";
import { getDb, type StoredInvitation } from "./db";
import { siteUrl } from "./env";
import { HttpError } from "./http";
import { sendMail } from "./mail";
import { claimAdmin, createBusiness, defaultNotify, newBusiness } from "./session";

const DAYS = 7;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const gone = () => new HttpError(410, "This invitation no longer works.");

type NewInvitation = Pick<StoredInvitation, "publicId" | "businessId" | "access" | "email" | "name" | "business" | "country" | "plan">;

/** Emails an invitation, then stores it. If the email fails, nothing is stored. */
export async function invite(i: NewInvitation, invitedBy: string) {
  const { invitations } = await getDb();
  const token = randomBytes(32).toString("base64url");
  await sendMail({
    to: i.email,
    subject: i.access ? `Join ${i.business} on ${site.name}` : `Your ${site.name} account is ready`,
    text: `${invitedBy} invited you to ${i.access ? `join ${i.business} on ${site.name}` : `open a ${site.name} account for ${i.business}`}. The link works for ${DAYS} days.\n\nIf you were not expecting this, you can ignore this email.`,
    link: { label: "Accept the invitation", url: `${siteUrl()}/accept-invitation?token=${token}` },
  });
  await invitations.insertOne({
    ...i, _id: hash(token), createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + DAYS * 86_400_000), claimedAt: null,
  });
}

export async function getInvitation(token: string): Promise<Invitation> {
  const { invitations } = await getDb();
  const i = await invitations.findOne({ _id: hash(token), claimedAt: null, expiresAt: { $gt: new Date() } });
  if (!i) throw gone();
  return { email: i.email, name: i.name, business: i.business, role: i.access };
}

export async function acceptInvitation(req: Request, token: string, input: { name: string; password: string }) {
  const d = await getDb();
  // Claiming in one step means two clicks cannot both use the invitation.
  const i = await d.invitations.findOneAndUpdate(
    { _id: hash(token), claimedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { claimedAt: new Date().toISOString() } },
  );
  if (!i) throw gone();
  const release = () => d.invitations.updateOne({ _id: i._id }, { $set: { claimedAt: null } });

  if (await d.users.findOne({ email: i.email })) {
    await release();
    throw new HttpError(409, `${i.email} already has a ${site.name} account. Ask to be invited with a different email address.`);
  }
  let res: Response;
  try {
    const headers = new Headers(req.headers);
    headers.delete("content-length");
    headers.delete("cookie");
    res = await handleAuth(
      new Request(`${siteUrl()}/api/auth/sign-up/email`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email: i.email, name: input.name, password: input.password, businessName: i.business }),
      }),
    );
  } catch (e) {
    await release();
    throw e;
  }
  if (!res.ok) {
    await release();
    return res;
  }
  const { user } = (await res.clone().json()) as { user: { id: string } };
  if (i.businessId && i.access) {
    const member = { teamId: i.publicId, businessId: i.businessId, access: i.access, jobTitle: "", notify: defaultNotify, removed: false };
    await d.members.updateOne({ _id: user.id }, { $set: member }, { upsert: true });
  } else {
    const business = newBusiness(`b_${user.id}`, i.business, i.email);
    business.settings.plan = i.plan;
    business.country = i.country;
    await createBusiness(d, user.id, business);
  }
  // The link reached this inbox, so the address is confirmed.
  await d.users.updateOne({ _id: new ObjectId(user.id) }, { $set: { emailVerified: true } });
  await d.invitations.deleteOne({ _id: i._id });
  return res;
}

/** Signs an admin in. Anyone else gets the same answer as for a wrong password. */
export async function adminSignIn(req: Request, input: { email: string; password: string }) {
  const headers = new Headers(req.headers);
  headers.delete("content-length");
  const res = await handleAuth(new Request(`${siteUrl()}/api/auth/sign-in/email`, { method: "POST", headers, body: JSON.stringify(input) }));
  if (!res.ok) return res;
  const { user, token } = (await res.clone().json()) as { user: { id: string }; token: string };
  const d = await getDb();
  const found = await d.users.findOne({ _id: new ObjectId(user.id) });
  if (found && (found.role === "admin" || (await claimAdmin({ id: user.id, email: found.email, emailVerified: found.emailVerified })))) return res;
  await (await getAuth().$context).internalAdapter.deleteSession(token);
  throw new HttpError(401, "That email and password do not match.");
}
