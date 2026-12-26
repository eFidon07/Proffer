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
  /** Null until its key is set. It comes before SMTP. The tests point the address at a pretend Resend. */
  resend: () => (process.env.RESEND_API_KEY ? { key: process.env.RESEND_API_KEY, url: process.env.RESEND_API_URL || "https://api.resend.com" } : null),
  /** Resend lends an address for trying things out. It reaches only the owner of the Resend account. */
  mailFrom: () => process.env.MAIL_FROM || (env.resend() ? "onboarding@resend.dev" : required("MAIL_FROM")),
  paystackKey: () => process.env.PAYSTACK_SECRET_KEY,
  paystackWebhookSecret: () => process.env.PAYSTACK_WEBHOOK_SECRET,
  /** The tests point this at a pretend Paystack. */
  paystackUrl: () => process.env.PAYSTACK_API_URL || "https://api.paystack.co",
  cronSecret: () => process.env.CRON_SECRET,
  /** Null until every R2 value is set. */
  r2: () => {
    const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID: accessKeyId, R2_SECRET_ACCESS_KEY: secretAccessKey, R2_BUCKET: bucket, R2_ENDPOINT } = process.env;
    if (!R2_ACCOUNT_ID || !accessKeyId || !secretAccessKey || !bucket) return null;
    return { accessKeyId, secretAccessKey, bucket, endpoint: R2_ENDPOINT || `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com` };
  },
  /** Null until every Cloudinary value is set. The tests point the addresses at a pretend Cloudinary. */
  cloudinary: () => {
    const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret, CLOUDINARY_TEST_URL: test } = process.env;
    if (!cloudName || !apiKey || !apiSecret) return null;
    return { cloudName, apiKey, apiSecret, apiUrl: test || "https://api.cloudinary.com", deliveryUrl: test || "https://res.cloudinary.com" };
  },
};

const imageStores = [
  ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"],
  ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"],
];

/** Where links in emails lead. Netlify previews link to themselves, not to the live site. See next.config.ts. */
export function siteUrl() {
  const preview = process.env.DEPLOY_CONTEXT && process.env.DEPLOY_CONTEXT !== "production" && process.env.DEPLOY_PRIME_URL;
  // Named in full, because on Netlify the build writes the address in here.
  return new URL(preview || process.env.NEXT_PUBLIC_SITE_URL || required("NEXT_PUBLIC_SITE_URL")).origin;
}

/** Every address this deployment answers on. */
export const siteOrigins = () => [siteUrl(), process.env.DEPLOY_PRIME_URL, process.env.DEPLOY_URL].filter((x): x is string => !!x);

/** `testing` means that emails reach only the owner of the Resend account, until MAIL_FROM is on a domain of your own. */
export function emailStatus() {
  const service = env.resend() ? "resend" : env.smtp() ? "smtp" : null;
  return { service, testing: service === "resend" && env.mailFrom().endsWith("@resend.dev") };
}

/** The names of settings that are still empty. Used by /api/health. */
export function missingSettings() {
  const needed = ["MONGODB_URI", "BETTER_AUTH_SECRET", "CRON_SECRET"];
  if (!process.env.NEXT_PUBLIC_SITE_URL) needed.push("NEXT_PUBLIC_SITE_URL");
  if (!env.resend()) needed.push(...(process.env.SMTP_HOST ? ["MAIL_FROM"] : ["RESEND_API_KEY"]));
  if (process.env.NEXT_PUBLIC_PAID_PLANS === "1") needed.push("PAYSTACK_SECRET_KEY", "PAYSTACK_WEBHOOK_SECRET");
  // Both image stores are optional, but one that is only half filled in is a mistake.
  for (const names of imageStores) if (names.some((name) => process.env[name])) needed.push(...names);
  return needed.filter((name) => !process.env[name]);
}
