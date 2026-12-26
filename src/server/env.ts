import "server-only";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. See .env.example.`);
  return value;
}

export const env = {
  mongoUri: () => required("MONGODB_URI"),
  authSecret: () => required("BETTER_AUTH_SECRET"),
  smtpUrl: () => process.env.SMTP_URL,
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
