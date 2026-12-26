// Email through a pretend Resend, copies of the database, and secrets that must stay on the server.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, truncate } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { browser, is, newQuote, ok, restart, site, start, stop, PNG } from "./helpers.mjs";

const [NAME, PORT] = ["proffer_test_services", 3396];
const run = promisify(execFile);
const sent = [];
const tries = [];
/** Answers to give before going back to normal. */
let next = [];
const resend = createServer(async (req, res) => {
  let raw = "";
  for await (const c of req) raw += c;
  const reply = (status, body) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
  if (req.headers.authorization !== "Bearer re_test") return reply(401, { statusCode: 401, name: "invalid_api_key", message: "API key is invalid" });
  if (req.url !== "/emails") return reply(404, {});
  const mail = JSON.parse(raw);
  const key = req.headers["idempotency-key"];
  tries.push(key);
  const answer = next.shift();
  if (answer) return reply(answer.statusCode, answer);
  if (mail.from.includes("@resend.dev") && mail.to[0] !== "me@s.example")
    return reply(403, { statusCode: 403, name: "validation_error", message: "You can only send testing emails to your own email address (me@s.example)." });
  sent.push({ ...mail, key });
  reply(200, { id: key });
});
const arrives = async (to, contains) => {
  for (let i = 0; i < 80; i++) {
    const m = sent.find((x) => x.to[0] === to && x.text.includes(contains));
    if (m) return m;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`No email to ${to} with "${contains}"\n${site.log}`);
};

let settings, folder;
before(async () => {
  await new Promise((done) => resend.listen(0, "127.0.0.1", done));
  folder = await mkdtemp(join(tmpdir(), "proffer-"));
  settings = { RESEND_API_KEY: "re_test", RESEND_API_URL: `http://127.0.0.1:${resend.address().port}`, SMTP_HOST: "", MAIL_FROM: "", PAYSTACK_SECRET_KEY: "x", PAYSTACK_WEBHOOK_SECRET: "x" };
  await start(NAME, PORT, settings);
});
after(async () => {
  await stop();
  resend.close();
  await rm(folder, { recursive: true });
});

const health = async () => (await fetch(`${site.url}/api/health`)).json();
const call = browser();
let quote;
const send = (to) => call("POST", `/quotes/${quote.id}/send`, { to, subject: "Your quotation", message: "Hello there" });

test("the key alone starts email in test mode, which reaches only the owner", async () => {
  const state = await health();
  assert.deepEqual([state.ok, state.email, state.missing.length], [true, { service: "resend", testing: true }, 0]);
  ok(await call("POST", "/auth/sign-up/email", { name: "Me", email: "me@s.example", password: "correct horse", businessName: 'Say "Hi" <Ltd>' }));
  const mail = await arrives("me@s.example", "confirm-email?token=");
  assert.equal(mail.from, '"Proffer" <onboarding@resend.dev>');
  ok(await call("GET", `/auth/verify-email?token=${/token=([\w.%-]+)/.exec(mail.text)[1]}`));
  quote = await newQuote(call);
  assert.match(is(502, await send("client@s.example")).message, /test mode/);
  assert.equal(ok(await call("GET", "/data?scope=app")).quotes[0].status, "draft");
  assert.ok(!site.log.includes("re_test"));
});

test("with a domain, quotations reach clients, and replies go to the business", async () => {
  await restart(NAME, PORT, { ...settings, MAIL_FROM: "hello@proffer.example" });
  assert.deepEqual((await health()).email, { service: "resend", testing: false });
  assert.equal(ok(await send("client@s.example")).status, "sent");
  const mail = await arrives("client@s.example", `/q/${quote.id}`);
  assert.match(mail.from, /^"[^"<>]+ via Proffer" <hello@proffer\.example>$/);
  assert.equal(mail.reply_to, "me@s.example");
  assert.match(mail.html, /Open the quotation/);
});

test("a busy Resend is tried again with the same key, and a used-up quota is not", async () => {
  tries.length = 0;
  next = [{ statusCode: 429, name: "rate_limit_exceeded", message: "Too many requests" }, { statusCode: 500, name: "internal_server_error", message: "Oops" }];
  ok(await send("again@s.example"));
  assert.equal(tries.length, 3);
  assert.equal(new Set(tries).size, 1);
  tries.length = 0;
  next = [{ statusCode: 429, name: "daily_quota_exceeded", message: "You have reached your daily email sending quota." }];
  assert.match(is(502, await send("more@s.example")).message, /tomorrow/);
  assert.equal(tries.length, 1);
});

test("a backup can be restored into an empty database, and only there", async () => {
  const { brand } = ok(await call("GET", "/data?scope=app"));
  ok(await call("PUT", "/data/brand", { ...brand, logo: PNG }));
  const url = new URL(process.env.TEST_MONGODB_URI);
  const script = (database, ...args) => {
    url.pathname = `/${database}`;
    return run(process.execPath, [resolve("scripts/backup.mjs"), ...args], { cwd: folder, env: { ...process.env, MONGODB_URI: url.href } });
  };
  const copy = `${NAME}_copy`;
  const other = site.db.client.db(copy);
  await other.dropDatabase();
  await script(NAME, "backup");
  const file = join("backups", (await readdir(join(folder, "backups")))[0]);
  await assert.rejects(script(NAME, "restore", file), /is not empty/);
  await script(copy, "restore", file);
  for (const name of ["user", "account", "businesses", "members", "quotes", "files", "templates", "plans", "platform"]) {
    const [a, b] = await Promise.all([site.db, other].map((d) => d.collection(name).find().sort({ _id: 1 }).toArray()));
    assert.ok(a.length, name);
    assert.deepEqual(b, a, name);
  }
  assert.equal(await other.collection("session").countDocuments(), 0);

  // The site runs on the copy: the same password, the same quotation, and its indexes are back.
  await restart(NAME, PORT, { ...settings, MONGODB_URI: url.href });
  const again = browser();
  ok(await again("POST", "/auth/sign-in/email", { email: "me@s.example", password: "correct horse" }));
  const data = ok(await again("GET", "/data?scope=app"));
  assert.equal(data.quotes[0].number, quote.number);
  assert.equal((await fetch(site.url + data.brand.logo)).status, 200);
  assert.ok((await other.collection("quotes").indexes()).length > 3);
  await other.dropDatabase();

  await truncate(join(folder, file), 300);
  await assert.rejects(script(copy, "restore", file), /damaged|not a complete/);
  assert.equal((await other.listCollections().toArray()).length, 0);
});

test("the live check finds what is not ready, and nothing that is", async () => {
  const { stdout } = await run(process.execPath, ["scripts/check-live.mjs", site.url], { env: { ...process.env, MAIL_FROM: "" } }).catch((e) => e);
  for (const name of ["Not a demo", "Private data", "Security headers"]) assert.match(stdout, new RegExp(`\u2713 ${name}`));
  assert.match(stdout, /\u2717 Support email .*\.example/);
  assert.match(stdout, /\u2717 Legal pages .*\[registered company name\]/);
});

test("no secret, or the name of one, is in what browsers download", async () => {
  const names = [...(await readFile(".env.example", "utf8")).matchAll(/^([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]).filter((n) => !n.startsWith("NEXT_PUBLIC_"));
  assert.ok(names.includes("RESEND_API_KEY") && names.length > 15);
  const words = names.flatMap((n) => [n, ...(/KEY|SECRET|PASSWORD|TOKEN|URI/.test(n) && process.env[n]?.length > 7 ? [process.env[n]] : [])]);
  let files = 0;
  for (const f of await readdir(".next/static", { recursive: true })) {
    if (!/\.(js|css|json|map)$/.test(f)) continue;
    files++;
    const text = await readFile(join(".next/static", f), "utf8");
    for (const [i, w] of words.entries()) assert.ok(!text.includes(w), `word ${i} of the list is in ${f}`);
  }
  assert.ok(files > 10);
});
