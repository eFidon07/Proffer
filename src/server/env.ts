import "server-only";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. See .env.example.`);
  return value;
}

export const env = {
  mongoUri: () => required("MONGODB_URI"),
  authSecret: () => required("BETTER_AUTH_SECRET"),
  /** Null until the mail server is set. */
  smtp: () => {
    const host = process.env.SMTP_HOST;
    if (!host) return null;
    const port = Number(process.env.SMTP_PORT || 587);
    const user = process.env.SMTP_USER;
    // 465 is encrypted from the start. The others switch to encryption, and `requireTLS` insists on it once a password is sent.
    return { host, port, secure: port === 465, requireTLS: !!user && port !== 465, auth: user ? { user, pass: process.env.SMTP_PASSWORD ?? "" } : undefined };
  },
  /** Becomes an admin as soon as this address is confirmed. */
  adminEmail: () => process.env.ADMIN_EMAIL?.trim().toLowerCase(),
  mailFrom: () => required("MAIL_FROM"),
  paystackKey: () => process.env.PAYSTACK_SECRET_KEY,
  paystackWebhookSecret: () => process.env.PAYSTACK_WEBHOOK_SECRET,
  /** The tests point this at a pretend Paystack. */
  paystackUrl: () => process.env.PAYSTACK_API_URL || "https://api.paystack.co",
  cronSecret: () => process.env.CRON_SECRET,
};

/** Where links in emails lead. Vercel preview builds link to themselves, not to the live site. */
export function siteUrl() {
  const preview = process.env.VERCEL_ENV === "preview" && (process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL);
  return preview ? `https://${preview}` : new URL(required("NEXT_PUBLIC_SITE_URL")).origin;
}

/** Every address this deployment answers on. */
export const siteOrigins = () => [
  siteUrl(),
  ...[process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter(Boolean).map((host) => `https://${host}`),
];

/** The names of settings that are still empty. Used by /api/health. */
export function missingSettings() {
  const needed = ["MONGODB_URI", "BETTER_AUTH_SECRET", "NEXT_PUBLIC_SITE_URL", "SMTP_HOST", "MAIL_FROM", "CRON_SECRET"];
  if (process.env.NEXT_PUBLIC_PAID_PLANS === "1") needed.push("PAYSTACK_SECRET_KEY", "PAYSTACK_WEBHOOK_SECRET");
  return needed.filter((name) => !process.env[name]);
}
