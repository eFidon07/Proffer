// Tries every setting in .env.local, or in the environment: npm run check-setup
// It sends no email, charges nobody and changes nothing.
import { MongoClient } from "mongodb";
import { createTransport } from "nodemailer";

const env = process.env;
let failed = false;
const say = (mark, name, text) => console.log(`${mark} ${name.padEnd(14)} ${text}`);
async function check(name, needs, run) {
  const missing = needs.filter((n) => !env[n]);
  try {
    if (missing.length) throw new Error(`${missing.join(", ")} not set`);
    say("\u2713", name, (await run()) ?? "ready");
  } catch (e) {
    failed = true;
    say("\u2717", name, e.message);
  }
}
const need = (ok, message) => {
  if (!ok) throw new Error(message);
};

await check("Site", ["NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_API_URL"], () => {
  const url = new URL(env.NEXT_PUBLIC_SITE_URL);
  need(env.NEXT_PUBLIC_API_URL === "/api", "NEXT_PUBLIC_API_URL should be /api");
  need(url.protocol === "https:" || url.hostname === "localhost", "NEXT_PUBLIC_SITE_URL should start with https://");
  return url.origin;
});
await check("Database", ["MONGODB_URI"], async () => {
  const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  try {
    await client.connect();
    const hello = await client.db("admin").command({ hello: 1 });
    need(hello.setName || hello.msg === "isdbgrid", "connected, but this is not a replica set. MongoDB Atlas always is one");
    return `connected to "${client.options.dbName === "test" ? "proffer" : client.options.dbName}"`;
  } finally {
    await client.close();
  }
});
await check("Sign-in", ["BETTER_AUTH_SECRET"], () => need(env.BETTER_AUTH_SECRET.length >= 32, "BETTER_AUTH_SECRET should have at least 32 characters"));
await check("Email", ["SMTP_HOST", "MAIL_FROM"], async () => {
  need(/^[^\s@<>]+@[^\s@<>]+$/.test(env.MAIL_FROM), "MAIL_FROM should be only an address, such as hello@example.com");
  const port = Number(env.SMTP_PORT || 587);
  const auth = env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? "" } : undefined;
  await createTransport({ host: env.SMTP_HOST, port, secure: port === 465, requireTLS: !!auth && port !== 465, auth, connectionTimeout: 8000 }).verify();
  return `signed in to ${env.SMTP_HOST}`;
});
await check("Daily job", ["CRON_SECRET"], () => need(env.CRON_SECRET.length >= 16, "CRON_SECRET should have at least 16 characters"));
if (env.ADMIN_EMAIL) say("\u2713", "First admin", env.ADMIN_EMAIL);
else say("-", "First admin", "ADMIN_EMAIL is empty");
if (env.NEXT_PUBLIC_PAID_PLANS !== "1") say("-", "Payments", "off, because NEXT_PUBLIC_PAID_PLANS is not 1");
else
  await check("Payments", ["PAYSTACK_SECRET_KEY", "PAYSTACK_WEBHOOK_SECRET"], async () => {
    need(env.PAYSTACK_WEBHOOK_SECRET.startsWith("whsec_"), "PAYSTACK_WEBHOOK_SECRET should start with whsec_");
    const res = await fetch(`${env.PAYSTACK_API_URL || "https://api.paystack.co"}/transaction?perPage=1`, { headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}` } });
    need(res.ok, `Paystack refused the key (${res.status})`);
    return env.PAYSTACK_SECRET_KEY.includes("_test_") ? "test key works" : "live key works";
  });
if (env.NEXT_PUBLIC_SENTRY_DSN) await check("Error tracking", [], () => need(/^https:\/\/\w+@[^/]+\/\d+$/.test(env.NEXT_PUBLIC_SENTRY_DSN), "NEXT_PUBLIC_SENTRY_DSN does not look like a Sentry address"));
else say("-", "Error tracking", "off, because NEXT_PUBLIC_SENTRY_DSN is empty");
process.exitCode = failed ? 1 : 0;
