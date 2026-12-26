// Plans, payments and the daily job, against a pretend Paystack. The README says how to run it.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { browser, daily, draft, is, mailCount, mailTo, newQuote, ok, PNG, respond, accept, save, sentQuote, signUp, site, start, stop, uid } from "./helpers.mjs";

const DAY = 86_400_000;
const SECRET = "whsec_only_for_tests";
const card = { authorization_code: "AUTH_good", reusable: true, brand: "visa", last4: "4081" };

/** What the pretend Paystack knows, and how it should behave next. */
const ps = { tx: new Map(), charges: [], refunds: [], charge: "success", refund: "pending", silent: false };
const paystack = createServer(async (req, res) => {
  let raw = "";
  for await (const c of req) raw += c;
  const body = raw ? JSON.parse(raw) : {};
  const reply = (status, data, message = "ok") => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: status < 400, message, data }));
  };
  if (req.headers.authorization !== "Bearer sk_test_x") return reply(401, null, "Invalid key");
  if (req.url === "/transaction/initialize") {
    ps.tx.set(body.reference, { ...body, status: "abandoned", callback: body.callback_url });
    return reply(200, { authorization_url: `https://checkout.example/${body.reference}`, access_code: "x", reference: body.reference });
  }
  if (req.url.startsWith("/transaction/verify/")) {
    const t = ps.tx.get(decodeURIComponent(req.url.split("/").at(-1)));
    return t ? reply(200, { ...t, customer: { email: t.email } }) : reply(400, null, "Transaction reference not found.");
  }
  if (req.url === "/transaction/charge_authorization") {
    ps.charges.push(body);
    if (ps.charge === "refuse") return reply(400, null, "Email does not match Authorization code");
    const t = { ...body, status: ps.charge === "paused" ? "ongoing" : ps.charge, channel: "card", authorization: card };
    ps.tx.set(body.reference, t);
    if (ps.silent) return req.socket.destroy();
    return reply(200, { ...t, customer: { email: t.email }, ...(ps.charge === "paused" && { paused: true, authorization_url: "https://bank.example/approve" }) });
  }
  if (req.url === "/refund") {
    ps.refunds.push(body);
    return ps.refund === "refuse" ? reply(400, null, "Refund window has closed") : reply(200, { status: ps.refund });
  }
  reply(404, null, "no such page");
});

before(async () => {
  await new Promise((r) => paystack.listen(0, "127.0.0.1", r));
  await start("proffer_test_billing", 3398, {
    PAYSTACK_SECRET_KEY: "sk_test_x", PAYSTACK_WEBHOOK_SECRET: SECRET, PAYSTACK_API_URL: `http://127.0.0.1:${paystack.address().port}`,
  });
});
after(async () => {
  paystack.close();
  await stop();
});

const app = async (call) => ok(await call("GET", "/data?scope=app"));
const business = (name) => site.db.collection("businesses").findOne({ "brand.businessName": name });
const edit = (name, $set) => site.db.collection("businesses").updateOne({ "brand.businessName": name }, { $set });
const days = (iso) => (Date.parse(iso) - Date.now()) / DAY;
const near = (a, b, by = 0.1) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`);
const month = (iso) => near(days(iso), 29.5, 1.6);

const checkout = async (call, plan) => ok(await call("POST", "/billing/checkout", { plan })).url.split("/").at(-1);
/** The customer pays on Paystack's page. */
function paid(reference, how = { channel: "card", authorization: card }) {
  Object.assign(ps.tx.get(reference), { status: "success", ...how });
  return reference;
}
const transfer = { channel: "bank_transfer", authorization: { reusable: false } };
const confirm = (call, reference) => call("POST", "/billing/confirm", { reference });
async function buy(call, plan, how) {
  const reference = paid(await checkout(call, plan), how);
  assert.equal(ok(await confirm(call, reference)).status, "paid");
  return reference;
}
function hook(event, data, { secret = SECRET, t = Math.floor(Date.now() / 1000), header } = {}) {
  const body = JSON.stringify({ event, data });
  const sign = (key) => createHmac("sha512", key).update(`${t}.${body}`).digest("hex");
  return fetch(`${site.url}/api/paystack/webhook`, {
    method: "POST", body, headers: { "Content-Type": "application/json", "Paystack-Signature": header ?? `t=${t},v1=whk_old:${"0".repeat(128)},v1=whk_1:${sign(secret)}` },
  }).then((r) => r.status);
}
/** Moves a business's paid time, as if days had passed. */
const endsIn = (name, n) => edit(name, { "billing.paidUntil": new Date(Date.now() + n * DAY).toISOString(), "billing.tryAt": "" });
async function runDaily() {
  const { status, body } = await daily();
  assert.equal(status, 200);
  return body;
}

test("paying for a plan", async () => {
  const call = await signUp("pay@b.example", "Pay Ltd");
  assert.equal((await app(call)).billing, null);
  is(422, await call("POST", "/billing/checkout", { plan: "free" }));
  is(422, await call("POST", "/billing/checkout", { plan: "gold" }));

  const reference = await checkout(call, "pro");
  assert.equal(ps.tx.get(reference).amount, 950_000);
  assert.equal(ps.tx.get(reference).currency, "NGN");
  assert.equal(ps.tx.get(reference).callback, `${site.url}/settings?tab=plan&payment=${reference}`);
  assert.equal(ok(await confirm(call, reference)).status, "failed"); // came back without paying
  assert.equal((await app(call)).settings.plan, "free");

  paid(reference);
  const other = await signUp("nosy@b.example", "Nosy Ltd");
  is(404, await confirm(other, reference));
  const done = await Promise.all([confirm(call, reference), confirm(call, reference), hook("charge.success", { reference }), hook("charge.success", { reference })]);
  assert.deepEqual([done[0].status, done[1].status, done[2], done[3]], [200, 200, 200, 200]);
  const { settings, billing, notices } = await app(call);
  assert.equal(settings.plan, "pro");
  month(billing.paidUntil); // once, not four times
  assert.equal(billing.card, "Visa ending 4081");
  assert.equal(notices.length, 1);
  assert.ok(!JSON.stringify(billing).includes("AUTH_"));

  // Settings saved from an old tab do not undo the plan.
  assert.equal(ok(await call("PUT", "/data/settings", { ...settings, plan: "free", taxRate: 5 })).plan, "pro");
});

test("webhooks need a valid, recent signature, and cannot invent a payment", async () => {
  const call = await signUp("hook@b.example", "Hook Ltd");
  const reference = await checkout(call, "pro");
  assert.equal(await hook("charge.success", { reference }), 200); // signed, but Paystack says it is not paid
  assert.equal((await app(call)).settings.plan, "free");
  paid(reference);
  assert.equal(await hook("charge.success", { reference }, { secret: "whsec_wrong" }), 401);
  assert.equal(await hook("charge.success", { reference }, { t: Math.floor(Date.now() / 1000) - 600 }), 401);
  for (const header of ["", "t=1,v1=x", "rubbish", `t=${Math.floor(Date.now() / 1000)},v1=:`]) assert.equal(await hook("charge.success", { reference }, { header }), 401);
  assert.equal((await app(call)).settings.plan, "free");
  assert.equal(await hook("charge.success", { reference }), 200);
  assert.equal((await app(call)).settings.plan, "pro");
  assert.equal(await hook("charge.success", { reference: "someone-elses" }), 200);
  assert.equal(await hook("transfer.success", {}), 200);

  // Paid less than the price: nothing is given.
  const cheap = await signUp("cheap@b.example", "Cheap Ltd");
  const low = paid(await checkout(cheap, "business"));
  ps.tx.get(low).amount = 100;
  assert.equal(ok(await confirm(cheap, low)).status, "failed");
  ps.tx.get(low).amount = 2_400_000;
  ps.tx.get(low).currency = "GHS";
  assert.equal(ok(await confirm(cheap, low)).status, "failed");
  site.log = site.log.replace(/^.*does not match what was asked for.*$/gm, "");
});

test("moving up, moving down and paying early", async () => {
  const call = await signUp("move@b.example", "Move Ltd");
  await buy(call, "pro");
  // Half way through the month.
  await edit("Move Ltd", { "billing.periodStart": new Date(Date.now() - 15 * DAY).toISOString(), "billing.paidUntil": new Date(Date.now() + 15 * DAY).toISOString() });
  const [a, b] = [await checkout(call, "business"), await checkout(call, "business")];
  near(ps.tx.get(a).amount / 100, 24000 - 4750, 5);
  ok(await confirm(call, paid(a)));
  let { settings, billing } = await app(call);
  assert.equal(settings.plan, "business");
  month(billing.paidUntil);
  // The second checkout offered the same unused time, so it buys only what was paid for.
  ok(await confirm(call, paid(b)));
  near(days((await app(call)).billing.paidUntil) - days(billing.paidUntil), (30 * 19250) / 24000, 0.2);

  is(409, await call("POST", "/billing/checkout", { plan: "pro" }));
  is(409, await call("POST", "/billing/checkout", { plan: "business" })); // already paid far ahead
  const down = ok(await call("POST", "/billing/plan", { plan: "pro" }));
  assert.deepEqual([down.plan, down.billing.nextPlan], ["business", "pro"]);
  assert.equal(ok(await call("POST", "/billing/plan", { plan: "business" })).billing.nextPlan, null);
  ok(await call("POST", "/billing/plan", { plan: "pro" }));

  // The smaller plan starts, at its own price, only when the paid time is over.
  await endsIn("Move Ltd", 0.5);
  ps.charges.length = 0;
  await runDaily();
  assert.equal(ps.charges.length, 0);
  await endsIn("Move Ltd", -0.1);
  await runDaily();
  assert.equal(ps.charges[0].amount, 950_000);
  ({ settings, billing } = await app(call));
  assert.deepEqual([settings.plan, billing.nextPlan], ["pro", null]);

  // Paying early adds a month.
  await endsIn("Move Ltd", 5);
  await buy(call, "pro", transfer);
  ({ billing } = await app(call));
  near(days(billing.paidUntil), 35, 1.6);
  assert.equal(billing.card, "Visa ending 4081"); // a transfer does not remove the card
});

test("a card renews by itself, once", async () => {
  const call = await signUp("renew@b.example", "Renew Ltd");
  await buy(call, "pro");
  await endsIn("Renew Ltd", 0.8);
  ps.charges.length = 0;
  await Promise.all([runDaily(), runDaily(), runDaily()]);
  assert.equal(ps.charges.length, 1);
  assert.deepEqual([ps.charges[0].email, ps.charges[0].authorization_code, ps.charges[0].amount], ["renew@b.example", "AUTH_good", 950_000]);
  near(days((await app(call)).billing.paidUntil), 30.8, 1.6);

  // Paystack took the money, but its answer was lost. The next run finds out instead of charging again.
  await endsIn("Renew Ltd", 0.5);
  ps.charges.length = 0;
  ps.silent = true;
  assert.equal((await runDaily()).errors, 1);
  ps.silent = false;
  site.log = "";
  await edit("Renew Ltd", { "billing.tryAt": "" });
  await runDaily(); // too soon to ask, and still not charged again
  await site.db.collection("payments").updateMany({ status: "pending", kind: "renewal" }, { $set: { at: new Date(Date.now() - DAY).toISOString() } });
  await runDaily();
  assert.equal(ps.charges.length, 1);
  near(days((await app(call)).billing.paidUntil), 30.5, 1.6);
});

test("a card that fails is tried four times, then the plan ends", async () => {
  const call = await signUp("fail@b.example", "Fail Ltd");
  await buy(call, "pro");
  await endsIn("Fail Ltd", 0.5);
  ps.charges.length = 0;
  ps.charge = "failed";
  await runDaily();
  await mailTo("fail@b.example", "could not charge Visa ending 4081");
  await runDaily(); // the same day: not again
  assert.equal(ps.charges.length, 1);
  let state = await app(call);
  assert.deepEqual([state.settings.plan, state.billing.pastDue], ["pro", true]);
  ps.charge = "refuse";
  for (let i = 0; i < 3; i++) {
    await edit("Fail Ltd", { "billing.tryAt": "" });
    await runDaily();
  }
  assert.equal(ps.charges.length, 4);
  assert.equal(mailCount("fail@b.example"), 0); // one email, not four
  await edit("Fail Ltd", { "billing.tryAt": "" });
  await runDaily();
  state = await app(call);
  assert.deepEqual([state.settings.plan, state.billing, ps.charges.length], ["free", null, 4]);
  await mailTo("fail@b.example", "plan has ended");

  // A bank that wants approval: the owner gets its link.
  ps.charge = "paused";
  await buy(call, "pro");
  await endsIn("Fail Ltd", 0.5);
  await runDaily();
  assert.ok((await mailTo("fail@b.example", "needs you to approve")).includes("https://bank.example/approve"));
  const approved = ps.charges.at(-1).reference;
  assert.equal((await app(call)).settings.plan, "pro");
  paid(approved);
  assert.equal(await hook("charge.success", { reference: approved }), 200);
  assert.equal((await app(call)).billing.pastDue, false);
  ps.charge = "success";
});

test("people without a card are reminded, then moved to Free", async () => {
  const call = await signUp("bank@b.example", "Bank Ltd");
  await buy(call, "pro", transfer);
  let { billing } = await app(call);
  assert.deepEqual([billing.card, billing.method], [null, "Bank transfer"]);
  await runDaily();
  assert.equal(mailCount("bank@b.example"), 0);
  await endsIn("Bank Ltd", 2.5);
  await runDaily();
  await runDaily();
  await mailTo("bank@b.example", "for another month");
  assert.equal(mailCount("bank@b.example"), 0);
  await endsIn("Bank Ltd", -2);
  await runDaily();
  assert.equal((await app(call)).settings.plan, "pro"); // three days' grace
  await endsIn("Bank Ltd", -3.1);
  await runDaily();
  assert.equal((await app(call)).settings.plan, "free");

  // Cancelling keeps what was paid for.
  await buy(call, "pro");
  ok(await call("POST", "/billing/plan", { plan: "free" }));
  await endsIn("Bank Ltd", 0.5);
  ps.charges.length = 0;
  await runDaily();
  assert.equal((await app(call)).settings.plan, "pro");
  await endsIn("Bank Ltd", -0.1);
  await runDaily();
  assert.equal((await app(call)).settings.plan, "free");
  assert.equal(ps.charges.length, 0);
});

test("refunds, and what admins may change", async () => {
  const call = await signUp("back@b.example", "Back Ltd");
  await signUp("chief@b.example", "HQ");
  await site.db.collection("user").updateOne({ email: "chief@b.example" }, { $set: { role: "admin" } });
  const admin = browser();
  ok(await admin("POST", "/admin/sign-in", { email: "chief@b.example", password: "correct horse" }));
  const reference = await buy(call, "pro");
  await checkout(call, "business"); // left unpaid
  let data = ok(await admin("GET", "/data?scope=admin"));
  const p = data.payments.find((x) => x.id === reference);
  assert.deepEqual([p.amount, p.method, p.status, p.userName], [9500, "Visa ending 4081", "paid", "Owner of Back Ltd"]);
  assert.ok(!("businessId" in p));
  assert.ok(data.payments.every((x) => ["paid", "failed", "refunding", "refunded"].includes(x.status)));

  const row = data.users.find((u) => u.email === "back@b.example");
  is(409, await admin("PUT", `/data/users/${row.id}`, { ...row, plan: "free" }));
  ok(await admin("PUT", `/data/users/${row.id}`, { ...row, note: "Good customer" }));

  const refund = (id) => admin("PUT", `/data/payments/${id}`, { ...p, id, status: "refunding" });
  is(403, await call("PUT", `/data/payments/${reference}`, { ...p, status: "refunding" }));
  is(422, await admin("PUT", `/data/payments/${reference}`, { ...p, status: "paid" }));
  ps.refund = "refuse";
  is(502, await refund(reference));
  assert.equal((await site.db.collection("payments").findOne({ _id: reference })).status, "paid");
  ps.refund = "pending";
  ps.refunds.length = 0;
  const tries = await Promise.all([refund(reference), refund(reference)]);
  assert.deepEqual(tries.map((r) => r.status).sort(), [200, 409]);
  assert.equal(ps.refunds.length, 1);
  assert.equal((await app(call)).settings.plan, "pro"); // until the money is back
  assert.equal((await app(call)).billing.card, null); // but nothing more is charged

  assert.equal(await hook("refund.failed", { transaction_reference: reference }), 200);
  await mailTo("chief@b.example", "failed");
  assert.equal((await app(call)).settings.plan, "pro");
  ok(await refund(reference));
  assert.equal(await hook("refund.processed", { transaction_reference: reference, amount: "950000" }), 200);
  assert.equal((await app(call)).settings.plan, "free");
  data = ok(await admin("GET", "/data?scope=admin"));
  assert.equal(data.payments.find((x) => x.id === reference).status, "refunded");
  assert.ok(data.audit.some((a) => a.action === "Refunded payment"));

  // Refunding a month paid in advance leaves the current one.
  await buy(call, "pro");
  const early = await buy(call, "pro");
  ok(await refund(early));
  assert.equal(await hook("refund.processed", { transaction_reference: early, amount: 950_000 }), 200);
  month((await app(call)).billing.paidUntil);
  assert.equal((await app(call)).settings.plan, "pro");

  // Prices: paid plans cannot be free, and a change reaches the landing page and new checkouts.
  const pro = data.plans.find((x) => x.id === "pro");
  is(422, await admin("PUT", "/data/plans/pro", { ...pro, price: 0 }));
  ok(await admin("PUT", "/data/plans/pro", { ...pro, price: 12345 }));
  assert.ok((await (await fetch(site.url)).text()).includes("12,345"));
  await endsIn("Back Ltd", 2);
  await runDaily();
  await mailTo("back@b.example", "Your next payment");
  ok(await admin("PUT", "/data/plans/pro", pro));
});

test("what Free leaves out", async () => {
  const call = await signUp("basic@b.example", "Basic Ltd");
  const { templates } = await app(call);
  const pro = templates.find((t) => t.tier === "pro");
  is(403, await save(call, draft(pro)));
  const own = { ...templates[0], id: uid("tpl"), own: true, tier: "free" };
  is(403, await call("PUT", `/data/templates/${own.id}`, own));
  const q = await sentQuote(call);
  const visitor = browser();
  assert.equal(ok(await visitor("GET", `/public/quotes/${q.id}`)).platform.drawnSignatures, false);
  is(403, await respond(visitor, q, accept(q, { mode: "drawn", signature: PNG })));
  await buy(call, "pro");
  ok(await save(call, draft(pro)));
  ok(await call("PUT", `/data/templates/${own.id}`, own));
  assert.equal(ok(await visitor("GET", `/public/quotes/${q.id}`)).platform.drawnSignatures, true);

  // A team that is larger than its plan can still read, but only the owner can change things.
  const { _id } = await business("Basic Ltd");
  const mate = await signUp("mate@b.example", "Mate");
  await app(mate);
  await site.db.collection("members").updateOne({ businessId: (await business("Mate"))._id }, { $set: { businessId: _id, access: "Editor" } });
  const draftQ = await newQuote(mate);
  assert.equal((await app(mate)).billing, null); // only the owner sees billing
  is(403, await mate("POST", "/billing/checkout", { plan: "business" }));
  await edit("Basic Ltd", { "settings.plan": "free" });
  assert.equal((await app(mate)).me.access, "Viewer");
  is(403, await save(mate, { ...draftQ, title: "x", revision: 2 }));
  ok(await save(call, { ...draftQ, title: "x", revision: 2 }));
});

test("trials", async () => {
  await site.db.collection("platform").updateOne({}, { $set: { trialDays: 14 } });
  const call = await signUp("trial@b.example", "Trial Ltd");
  let { settings, billing } = await app(call);
  await site.db.collection("platform").updateOne({}, { $set: { trialDays: 0 } });
  assert.deepEqual([settings.plan, billing.trial], ["pro", true]);
  near(days(billing.paidUntil), 14);
  is(409, await call("POST", "/billing/plan", { plan: "free" }));
  await endsIn("Trial Ltd", 2);
  await runDaily();
  await mailTo("trial@b.example", "trial ends on");
  const reference = await checkout(call, "pro");
  assert.equal(ps.tx.get(reference).amount, 950_000);
  await endsIn("Trial Ltd", -0.1);
  await runDaily();
  assert.equal((await app(call)).settings.plan, "free");
  // They had the payment page open the whole time.
  ok(await confirm(call, paid(reference)));
  ({ settings, billing } = await app(call));
  assert.deepEqual([settings.plan, billing.trial], ["pro", false]);
});

test("client reminders and expiry warnings", async () => {
  is(401, await daily("wrong"));
  const call = await signUp("remind@b.example", "Remind Ltd");
  await buy(call, "pro");
  const { settings } = await app(call);
  ok(await call("PUT", "/data/settings", { ...settings, reminders: { enabled: true, afterDays: 4, beforeExpiryDays: 2 } }));
  const quotes = site.db.collection("quotes");
  /** Sends a quotation, then moves its history back in time. */
  async function sent(client, { ago, left = 15, ...rest }) {
    const q = await sentQuote(call, { client: { name: "Ada Client", company: "", email: client, phone: "", address: "" } });
    const at = new Date(Date.now() - ago * DAY).toISOString();
    const validUntil = new Date(Date.now() + left * DAY).toISOString().slice(0, 10);
    await quotes.updateOne({ _id: q.id }, { $set: { activity: [{ id: "a", kind: "sent", text: "Sent", at }], validUntil, ...rest } });
    return q.id;
  }
  const due = await sent("due@c.example", { ago: 4 });
  await sent("fresh@c.example", { ago: 2 });
  await sent("ancient@c.example", { ago: 60 });
  await sent("asked@c.example", { ago: 5, messages: [{ id: "m", from: "client", author: "Ada", text: "?", at: new Date().toISOString() }] });
  await sent("done@c.example", { ago: 5, status: "accepted" });
  await sent("gone@c.example", { ago: 5, left: -1 });
  await sent("filed@c.example", { ago: 5, archived: true });
  await sent("taken@c.example", { ago: 5, removed: true });
  const ending = await sent("ending@c.example", { ago: 3, left: 2 });
  await Promise.all([runDaily(), runDaily()]);
  await runDaily();
  const mail = await mailTo("due@c.example", "This is a reminder");
  assert.ok(mail.includes(`/q/${due}`) && mail.includes("Remind Ltd via Proffer"));
  await mailTo("ending@c.example", "This is a reminder");
  for (const who of ["due", "ending", "fresh", "ancient", "asked", "done", "gone", "filed", "taken"]) assert.equal(mailCount(`${who}@c.example`), 0, who);
  await mailTo("remind@b.example", "expires in 2 days");
  const data = await app(call);
  assert.equal(data.quotes.find((q) => q.id === due).activity[0].text, "Reminder sent to due@c.example");
  assert.ok(!("reminded" in data.quotes.find((q) => q.id === due)));
  assert.equal(data.notices.filter((n) => n.text.includes("expires in 2 days")).length, 1);

  // A new date starts again.
  await quotes.updateOne({ _id: ending }, { $set: { validUntil: new Date(Date.now() + DAY).toISOString().slice(0, 10), activity: [{ id: "b", kind: "sent", text: "Sent", at: new Date(Date.now() - 2 * DAY).toISOString() }] } });
  await runDaily();
  await mailTo("ending@c.example", "This is a reminder");

  // On Free, clients are left alone.
  await quotes.updateOne({ _id: due }, { $unset: { reminded: "" }, $set: { activity: [{ id: "c", kind: "sent", text: "Sent", at: new Date(Date.now() - 4 * DAY).toISOString() }] } });
  await edit("Remind Ltd", { "settings.plan": "free" });
  await runDaily();
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(mailCount("due@c.example"), 0);
});

test("a disputed payment is never refunded twice or charged again, and ends as Paystack says", async () => {
  const call = await signUp("dispute@b.example");
  const admin = browser();
  ok(await admin("POST", "/admin/sign-in", { email: "chief@b.example", password: "correct horse" }));
  const event = (name, reference, id, more = {}) => hook(`charge.dispute.${name}`, { id, transaction: { reference }, ...more });
  const stored = (reference) => site.db.collection("payments").findOne({ _id: reference });

  // Won: the plan stays.
  const first = await buy(call, "pro");
  assert.ok((await app(call)).billing.card);
  const before = mailCount("chief@b.example");
  assert.equal(await event("create", first, 11), 200);
  assert.equal(await event("remind", first, 11), 200);
  await mailTo("chief@b.example", "asked their bank to return");
  assert.equal(mailCount("chief@b.example"), before);
  assert.equal((await app(call)).billing.card, null);
  const shown = ok(await admin("GET", "/data?scope=admin")).payments.find((x) => x.id === first);
  assert.equal(shown.disputed, true);
  assert.match(is(409, await admin("PUT", `/data/payments/${first}`, { ...shown, status: "refunding" })).message, /disputed/);
  assert.equal(await event("resolve", first, 11, { resolution: "declined" }), 200);
  await mailTo("chief@b.example", "keeps their plan until");
  assert.equal(await event("remind", first, 11), 200); // late
  assert.equal((await stored(first)).disputed, undefined);
  assert.equal((await app(call)).settings.plan, "pro");

  // An unclear ending changes nothing and asks a person to look.
  assert.equal(await event("create", first, 12), 200);
  assert.equal(await event("resolve", first, 12, { resolution: "merchant-accepted", refund_amount: 100 }), 200);
  await mailTo("chief@b.example", "has ended");
  assert.equal((await stored(first)).status, "paid");

  // Lost: the money goes back, and the time it bought ends.
  assert.equal(await event("create", first, 13), 200);
  assert.equal(await event("resolve", first, 13, { resolution: "merchant-accepted", refund_amount: 950_000 }), 200);
  assert.equal(await event("resolve", first, 13, { resolution: "merchant-accepted", refund_amount: 950_000 }), 200);
  assert.equal((await stored(first)).status, "refunded");
  assert.equal((await app(call)).settings.plan, "free");
  assert.equal(await event("create", "PF-unknown", 14), 200);
});

test("nothing failed on the server along the way", () => {
  assert.ok(!/Error|⨯/.test(site.log), site.log);
});
