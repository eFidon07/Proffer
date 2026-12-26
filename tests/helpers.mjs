// Starts the built site against a real database and a pretend mail server.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { MongoClient } from "mongodb";
import { SMTPServer } from "smtp-server";

const uri = process.env.TEST_MONGODB_URI;
if (!uri) throw new Error("Set TEST_MONGODB_URI to a MongoDB replica set that is only for tests.");

const client = new MongoClient(uri);
const mails = [];
export const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** Filled in by `start`. Each test file runs its own copy, on its own port and database. */
export const site = { url: "", log: "", db: null };
let server;

const smtp = new SMTPServer({
  authOptional: true,
  disabledCommands: ["STARTTLS"],
  onData(stream, session, done) {
    let raw = "";
    stream.on("data", (c) => (raw += c));
    stream.on("end", () => {
      // Undo the line wrapping that email uses, so links are in one piece.
      const text = raw.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      mails.push({ to: session.envelope.rcptTo.map((r) => r.address), text });
      done();
    });
  },
});

// Values in .env.local must not send test images or emails to a real account.
const noStores = Object.fromEntries(
  ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "R2_ENDPOINT", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "RESEND_API_KEY", "RESEND_API_URL"].map((k) => [k, ""]),
);

/** Erases the database called `name`, then starts the site. */
export async function start(name, port, env = {}) {
  await client.connect();
  site.db = client.db(name);
  site.url = `http://localhost:${port}`;
  await site.db.dropDatabase();
  await new Promise((ok) => smtp.listen(0, "127.0.0.1", ok));
  await run(name, port, env);
}

/** Starts the site again with other settings, and keeps its database. */
export async function restart(name, port, env) {
  const gone = new Promise((ok) => server.once("exit", ok));
  server.kill();
  await gone;
  await run(name, port, env);
}

async function run(name, port, env) {
  const target = new URL(uri);
  target.pathname = `/${name}`;
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
    env: {
      ...process.env, ...noStores, MONGODB_URI: target.href, BETTER_AUTH_SECRET: "only-for-tests-only-for-tests-only-for-tests", NEXT_PUBLIC_SITE_URL: site.url,
      SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.server.address().port), MAIL_FROM: "hello@proffer.example", CRON_SECRET: "only-for-tests-cron", ...env,
    },
  });
  server.stdout.on("data", (c) => (site.log += c));
  server.stderr.on("data", (c) => (site.log += c));
  for (let i = 0; i < 100; i++) {
    if (await fetch(site.url).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`The site did not start.\n${site.log}`);
}

export async function stop() {
  server?.kill();
  smtp.close();
  await client.close();
}

/* ---------- Helpers ---------- */

let people = 0;
/** A browser: keeps its cookies, and has its own network address. */
export function browser() {
  const ip = `203.0.113.${++people}`;
  let cookie = "";
  return async function call(method, path, body, headers = {}) {
    const res = await fetch(`${site.url}/api${path}`, {
      method, redirect: "manual",
      headers: { "Content-Type": "application/json", Origin: site.url, "X-Forwarded-For": ip, ...(cookie && { cookie }), ...headers },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    const set = res.headers.getSetCookie();
    if (set.length) cookie = set.map((c) => c.split(";")[0]).filter((c) => !c.endsWith("=")).join("; ");
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = text; }
    return { status: res.status, body: json, headers: res.headers, cookie };
  };
}
export const random = (n) => Array.from({ length: n }, () => "abcdefghijkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 32)]).join("");
export const uid = (p) => `${p}_${random(26)}`;
export const ok = (r) => (assert.equal(r.status, 200, JSON.stringify(r.body)), r.body);
export const is = (status, r) => (assert.equal(r.status, status, JSON.stringify(r.body)), r.body);

export async function mailTo(address, contains = "") {
  for (let i = 0; i < 50; i++) {
    const at = mails.findLastIndex((m) => m.to.includes(address) && m.text.includes(contains));
    if (at >= 0) return mails.splice(at, 1)[0].text;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`No email to ${address} with "${contains}".\n${site.log}`);
}
export const tokenIn = (mail) => decodeURIComponent(/token=([\w.%-]+)/.exec(mail)[1]);

export async function signUp(email, business = "Acme", { confirm = true } = {}) {
  const call = browser();
  ok(await call("POST", "/auth/sign-up/email", { name: `Owner of ${business}`, email, password: "correct horse", businessName: business }));
  const mail = await mailTo(email, "confirm-email");
  if (confirm) ok(await call("GET", `/auth/verify-email?token=${encodeURIComponent(tokenIn(mail))}`));
  return call;
}

export function draft(template, extra = {}) {
  const { title, currency, taxLabel, taxRate, discount, items, blocks, design } = template;
  const at = new Date().toISOString();
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  return {
    title, currency, taxLabel, taxRate, discount, items, blocks, design, id: uid("q"), number: "guess", clientId: "",
    client: { name: "Ada Client", company: "Client Ltd", email: "ada@client.example", phone: "", address: "" }, status: "draft",
    issueDate: day(0), validUntil: day(21), templateId: template.id, views: 0, activity: [{ id: uid("ac"), kind: "created", text: "Created", at }],
    messages: [], revision: 1, internalNote: "secret margin 40%", archived: false, createdAt: at, updatedAt: at, ...extra,
  };
}
export const save = (call, q) => call("PUT", `/data/quotes/${q.id}`, q);
export const round = (n) => Math.round(n * 100) / 100;
export function total(q, chosen = []) {
  const sub = q.items.filter((i) => !i.optional || chosen.includes(i.id)).reduce((s, i) => s + round(i.qty * i.price), 0);
  const off = q.discount.type === "percent" ? (sub * q.discount.value) / 100 : q.discount.value;
  return round((sub - off) * (1 + q.taxRate / 100));
}
export async function newQuote(call, extra) {
  const { templates } = ok(await call("GET", "/data?scope=app"));
  return ok(await save(call, draft(templates.find((t) => t.id === "tpl_web"), extra)));
}
/** Copies `q` straight into the database, each one minute older than the last. */
export async function manyQuotes(q, count) {
  const { _id: _, ...rest } = await site.db.collection("quotes").findOne({ _id: q.id });
  const copies = Array.from({ length: count }, (_, i) => {
    const at = new Date(Date.parse(q.updatedAt) - (i + 1) * 60_000).toISOString();
    return { ...rest, _id: uid("q"), number: `Old-${i + 1}`, title: `Old job ${i + 1}`, createdAt: at, updatedAt: at };
  });
  await site.db.collection("quotes").insertMany(copies);
  return copies;
}
export async function sentQuote(call, extra) {
  const q = await newQuote(call, extra);
  return ok(await save(call, { ...q, status: "sent" }));
}
export const accept = (q, extra = {}) => ({ kind: "accept", name: "Ada Client", mode: "typed", optionalItemIds: [], revision: q.revision, total: total(q), ...extra });
export const respond = (call, q, r) => call("POST", `/public/quotes/${q.id}/responses`, r);

export const daily = (secret = "only-for-tests-cron") =>
  fetch(`${site.url}/api/jobs/daily`, { headers: { Authorization: `Bearer ${secret}` } }).then(async (r) => ({ status: r.status, body: await r.json() }));
export const mailCount = (address) => mails.filter((m) => m.to.includes(address)).length;
