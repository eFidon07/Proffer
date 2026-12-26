import "server-only";
import { ObjectId } from "mongodb";
import { features } from "@/lib/features";
import { getAuth } from "./auth";
import { newTrial } from "./trial";
import { getDb, type Business, type Db, type Member, type Role } from "./db";
import { env } from "./env";
import { HttpError } from "./http";

export interface User {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  admin: boolean;
}

export interface Session {
  user: User;
  member: Member;
  business: Business;
  /** The team is larger than the plan allows, so only the owner can make changes. */
  overSeats: boolean;
}

export const defaultNotify = { viewed: true, accepted: true, message: true, expiring: true, product: false };

/** Makes the person named in ADMIN_EMAIL an admin, once they have proved the address is theirs. */
export async function claimAdmin(u: { id: string; email: string; emailVerified: boolean }) {
  if (!u.emailVerified || !env.adminEmail() || u.email.toLowerCase() !== env.adminEmail()) return false;
  await (await getDb()).users.updateOne({ _id: new ObjectId(u.id) }, { $set: { role: "admin" } });
  return true;
}

export async function getUser(headers: Headers): Promise<User | null> {
  const session = await getAuth().api.getSession({ headers });
  if (!session || session.user.suspended) return null;
  const { id, name, email, emailVerified, role } = session.user;
  return { id, name, email, emailVerified, admin: role === "admin" || (await claimAdmin({ id, email, emailVerified })) };
}

export async function requireUser(headers: Headers) {
  const user = await getUser(headers);
  if (!user) throw new HttpError(401, "You have been signed out. Sign in again to continue.");
  return user;
}

export async function requireAdmin(headers: Headers) {
  const user = await requireUser(headers);
  if (!user.admin) throw new HttpError(403, "Only admins can do this.");
  return user;
}

export function newBusiness(id: string, name: string, email: string): Business {
  return {
    _id: id,
    brand: {
      businessName: name, tagline: "", logo: null, email, phone: "", address: "", website: "", taxId: "", accent: "#0e5f56",
      headingFont: "baskerville", bodyFont: "dm-sans", bankDetails: "", defaultTerms: "", footerNote: "",
    },
    settings: {
      currency: "NGN", taxLabel: "VAT", taxRate: 7.5, validityDays: 21, numberPrefix: "Q-", nextNumber: 1001, plan: "free",
      reminders: { enabled: false, afterDays: 4, beforeExpiryDays: 2 },
    },
    suspended: false,
    country: "",
    staffNote: "",
    createdAt: new Date().toISOString(),
  };
}

/** Creates a business and its owner. The ids come from the user, so running this twice changes nothing. */
export async function createBusiness(d: Db, userId: string, business: Business) {
  const { _id, ...rest } = business;
  await d.businesses.updateOne({ _id }, { $setOnInsert: rest }, { upsert: true });
  await d.members.updateOne(
    { _id: userId },
    { $setOnInsert: { teamId: `tm_${userId}`, businessId: _id, access: "Owner", jobTitle: "", notify: defaultNotify, removed: false } },
    { upsert: true },
  );
}

/** Who is asking, and which business they may see. Null for signed-out visitors. */
export async function getSession(headers: Headers): Promise<Session | null> {
  const user = await getUser(headers);
  if (!user) return null;
  const d = await getDb();
  let member = await d.members.findOne({ _id: user.id });
  if (!member) {
    // First request after signing up.
    const account = await d.users.findOne({ _id: new ObjectId(user.id) });
    const business = newBusiness(`b_${user.id}`, account?.businessName || user.name, user.email);
    const days = features.paidPlans ? (await d.platform.findOne({ _id: "platform" }))!.trialDays : 0;
    if (days > 0) {
      business.settings.plan = "pro";
      business.billing = newTrial(days);
    }
    await createBusiness(d, user.id, business);
    member = await d.members.findOne({ _id: user.id });
  }
  if (!member || member.removed) throw new HttpError(403, "You are no longer part of this team. Ask the owner to invite you again.");
  const business = await d.businesses.findOne({ _id: member.businessId });
  if (!business || business.suspended) throw new HttpError(403, "This account is suspended. Contact support.");
  if (member.access === "Owner") return { user, member, business, overSeats: false };
  const [people, plan] = await Promise.all([
    d.members.countDocuments({ businessId: business._id, removed: false }),
    d.plans.findOne({ _id: business.settings.plan }),
  ]);
  const overSeats = !!plan && people > plan.seats;
  return { user, member: overSeats ? { ...member, access: "Viewer" } : member, business, overSeats };
}

export async function requireSession(headers: Headers) {
  const session = await getSession(headers);
  if (!session) throw new HttpError(401, "You have been signed out. Sign in again to continue.");
  return session;
}

const rank: Record<Role, number> = { Viewer: 0, Editor: 1, Owner: 2 };

export function requireAccess(s: Session, needed: "Editor" | "Owner") {
  if (rank[s.member.access] >= rank[needed]) return;
  if (s.overSeats) throw new HttpError(403, "Your team is larger than its plan allows, so only the owner can make changes.");
  throw new HttpError(403, needed === "Owner" ? "Only the owner of this business can change this." : "You can read this, but not change it. Ask the owner for Editor access.");
}
