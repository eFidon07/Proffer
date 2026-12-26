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
  return new URL(preview || required("NEXT_PUBLIC_SITE_URL")).origin;
}

/** Every address this deployment answers on. */
export const siteOrigins = () => [siteUrl(), process.env.DEPLOY_PRIME_URL, process.env.DEPLOY_URL].filter((x): x is string => !!x);

/** The names of settings that are still empty. Used by /api/health. */
export function missingSettings() {
  const needed = ["MONGODB_URI", "BETTER_AUTH_SECRET", "NEXT_PUBLIC_SITE_URL", "SMTP_HOST", "MAIL_FROM", "CRON_SECRET"];
  if (process.env.NEXT_PUBLIC_PAID_PLANS === "1") needed.push("PAYSTACK_SECRET_KEY", "PAYSTACK_WEBHOOK_SECRET");
  // Both image stores are optional, but one that is only half filled in is a mistake.
  for (const names of imageStores) if (names.some((name) => process.env[name])) needed.push(...names);
  return needed.filter((name) => !process.env[name]);
}
