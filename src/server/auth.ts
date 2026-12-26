import "server-only";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { ObjectId } from "mongodb";
import { site } from "@/lib/site";
import { connection } from "./db";
import { env, siteOrigins, siteUrl } from "./env";
import { clientIp } from "./http";
import { sendMailLater } from "./mail";

function create() {
  const { db, client, users, invitations, platform } = connection();
  return betterAuth({
    appName: site.name,
    baseURL: siteUrl(),
    trustedOrigins: siteOrigins(),
    secret: env.authSecret(),
    database: mongodbAdapter(db, { client }),
    telemetry: { enabled: false },
    user: {
      additionalFields: {
        /** Asked for at sign-up, and used to name the new business. */
        businessName: { type: "string", required: false },
        // `input: false` means nobody can set these through a request.
        role: { type: "string", required: false, defaultValue: "user", input: false },
        /** Which Terms and Privacy Policy the person agreed to, and when. */
        termsVersion: { type: "string", required: false, input: false },
        termsAcceptedAt: { type: "date", required: false, input: false },
        suspended: { type: "boolean", required: false, defaultValue: false, input: false },
      },
      // The address changes only when the link sent to the new one is used.
      changeEmail: { enabled: true },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 3600,
      sendResetPassword: async ({ user, token }) =>
        sendMailLater({
          to: user.email,
          subject: `Reset your ${site.name} password`,
          text: "Use the button below to choose a new password. It works once, for one hour.\n\nIf you did not ask for this, you can ignore this email.",
          link: { label: "Choose a new password", url: `${siteUrl()}/reset-password?token=${token}` },
        }),
    },
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: 24 * 3600,
      sendVerificationEmail: async ({ user, token }) => {
        // An invitation already proved that this person reads this inbox.
        if (await invitations.findOne({ email: user.email, claimedAt: { $ne: null } })) return;
        sendMailLater({
          to: user.email,
          subject: "Confirm your email address",
          text: `Confirm this address to use it with ${site.name}. The link works for 24 hours.\n\nIf you did not ask for this, you can ignore this email.`,
          link: { label: "Confirm my email", url: `${siteUrl()}/confirm-email?token=${encodeURIComponent(token)}` },
        });
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const open = (await platform.findOne({ _id: "platform" }))?.signupsOpen ?? true;
            if (open || (await invitations.findOne({ email: user.email, claimedAt: { $ne: null } })))
              // The sign-up and invitation forms both say that going on means agreeing.
              return { data: { ...user, termsVersion: site.legal.updated, termsAcceptedAt: new Date() } };
            throw new APIError("FORBIDDEN", { message: "New accounts are by invitation only at the moment." });
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            const user = await users.findOne({ _id: new ObjectId(session.userId) });
            if (user?.suspended) throw new APIError("FORBIDDEN", { message: "This account is suspended. Contact support." });
          },
        },
      },
    },
    rateLimit: {
      enabled: process.env.NODE_ENV === "production",
      // Serverless instances do not share memory, so the counts live in the database.
      storage: "database",
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/sign-up/email": { window: 3600, max: 10 },
        "/request-password-reset": { window: 900, max: 5 },
        "/send-verification-email": { window: 900, max: 5 },
        "/change-password": { window: 60, max: 5 },
      },
    },
    plugins: [nextCookies()],
  });
}

const cache = globalThis as unknown as { profferAuth?: ReturnType<typeof create> };

/** Created on first use, because a build has no database settings. */
export const getAuth = () => (cache.profferAuth ??= create());

const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password do not match.",
  USER_ALREADY_EXISTS: "There is already an account with this email. Sign in instead.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "There is already an account with this email. Sign in instead.",
  INVALID_PASSWORD: "Your current password is not right.",
  PASSWORD_TOO_SHORT: "Use at least 8 characters.",
  PASSWORD_TOO_LONG: "Use a shorter password.",
};

/**
 * Passes a request to Better Auth, then adjusts its errors to what the sign-in pages expect:
 * 410 when an emailed link no longer works, and 422 with a message for anything the person can correct.
 */
export async function handleAuth(req: Request): Promise<Response> {
  // Better Auth counts attempts by this header, so it must hold the address we trust.
  const headers = new Headers(req.headers);
  headers.set("x-forwarded-for", clientIp(req));
  const res = await getAuth().handler(new Request(req, { headers }));
  if (res.status < 400) return res;
  const body = (await res.clone().json().catch(() => null)) as { code?: string; message?: string } | null;
  const code = body?.code ?? "";
  if (res.status === 429) return Response.json({ message: "Too many attempts. Wait a while, then try again." }, { status: 429 });
  if (["INVALID_TOKEN", "TOKEN_EXPIRED"].includes(code)) return Response.json({ message: "This link no longer works." }, { status: 410 });
  const status = code === "INVALID_PASSWORD" || code.startsWith("PASSWORD_") ? 422 : res.status;
  return Response.json({ message: messages[code] ?? body?.message ?? "Something went wrong. Try again." }, { status });
}
