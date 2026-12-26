// Tries every setting in .env.local, or in the environment: npm run check-setup
// It sends no email, charges nobody and changes nothing.
import { AwsClient } from "aws4fetch";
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

await check("Site", ["NEXT_PUBLIC_API_URL"], () => {
  if (!env.NEXT_PUBLIC_SITE_URL) return "no address set. Netlify fills it in. Anywhere else, set NEXT_PUBLIC_SITE_URL";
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
const mailFrom = env.MAIL_FROM || (env.RESEND_API_KEY ? "onboarding@resend.dev" : "");
if (env.RESEND_API_KEY)
  await check("Email", [], async () => {
    need(/^[^\s@<>]+@[^\s@<>]+$/.test(mailFrom), "MAIL_FROM should be only an address, such as hello@example.com");
    const res = await fetch(`${env.RESEND_API_URL || "https://api.resend.com"}/domains`, { headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "User-Agent": "nodejs" } });
    const body = await res.json().catch(() => ({}));
    // A key that may only send cannot list domains, but this answer shows that Resend knows it.
    const sendOnly = body.name === "restricted_api_key";
    need(res.ok || sendOnly, `Resend refused the key (${res.status})`);
    if (mailFrom.endsWith("@resend.dev")) return "Resend works, in test mode: emails reach only the address you joined Resend with";
    if (sendOnly) return `Resend works. Check on resend.com/domains that the domain of ${mailFrom} says Verified`;
    const domain = body.data?.find((x) => x.name === mailFrom.split("@")[1]);
    need(domain, `add the domain of ${mailFrom} on resend.com/domains`);
    need(domain.status === "verified", `${domain.name} is not verified yet (${domain.status}). See resend.com/domains`);
    return `Resend works, and ${domain.name} is verified`;
  });
else await check("Email", env.SMTP_HOST ? ["MAIL_FROM"] : ["RESEND_API_KEY"], async () => {
  need(/^[^\s@<>]+@[^\s@<>]+$/.test(env.MAIL_FROM), "MAIL_FROM should be only an address, such as hello@example.com");
  const port = Number(env.SMTP_PORT || 587);
  const auth = env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? "" } : undefined;
  await createTransport({ host: env.SMTP_HOST, port, secure: port === 465, requireTLS: !!auth && port !== 465, auth, connectionTimeout: 8000 }).verify();
  return `signed in to ${env.SMTP_HOST}`;
});
await check("Daily job", ["CRON_SECRET"], () => need(env.CRON_SECRET.length >= 16, "CRON_SECRET should have at least 16 characters"));
const filled = (names) => names.some((n) => env[n]);
const r2 = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"];
const cloudinary = ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"];
if (filled(r2))
  await check("R2", r2, async () => {
    const client = new AwsClient({ accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, service: "s3", region: "auto", retries: 0 });
    const res = await client.fetch(`${env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`}/${env.R2_BUCKET}?list-type=2&max-keys=1`);
    need(res.ok, `R2 refused (${res.status}). Check the keys, the bucket's name, and that the token may read and write it`);
    return `bucket "${env.R2_BUCKET}" opens. New images go here`;
  });
if (filled(cloudinary))
  await check("Cloudinary", cloudinary, async () => {
    const auth = Buffer.from(`${env.CLOUDINARY_API_KEY}:${env.CLOUDINARY_API_SECRET}`).toString("base64");
    const res = await fetch(`${env.CLOUDINARY_TEST_URL || "https://api.cloudinary.com"}/v1_1/${env.CLOUDINARY_CLOUD_NAME}/ping`, { headers: { Authorization: `Basic ${auth}` } });
    need(res.ok, `Cloudinary refused the values (${res.status})`);
    return r2.every((n) => env[n]) ? "signed in. R2 is used first" : "signed in. New images go here";
  });
if (!filled(r2) && !filled(cloudinary)) say("-", "Images", "kept in the database");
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
