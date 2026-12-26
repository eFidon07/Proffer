// Accounts, quotations, teams and admins. The README says how to run it.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { PNG, browser, random, uid, ok, is, mailTo, tokenIn, signUp, draft, save, total, newQuote, manyQuotes, sentQuote, accept, respond, site, start, stop } from "./helpers.mjs";

before(() => start("proffer_test", 3399, { ADMIN_EMAIL: "First.Admin@a.example", PAYSTACK_SECRET_KEY: "", PAYSTACK_WEBHOOK_SECRET: "" }));
after(stop);

/* ---------- Sign-in ---------- */

test("signing up creates a business, and signing out ends the session", async () => {
  const call = await signUp("one@a.example", "First Studio");
  const data = ok(await call("GET", "/data?scope=app"));
  assert.equal(data.brand.businessName, "First Studio");
  assert.equal(data.settings.email, "one@a.example");
  assert.deepEqual(data.me, { name: "Owner of First Studio", admin: false, access: "Owner" });
  assert.equal(data.team.length, 1);
  assert.ok(data.templates.some((t) => t.id === "tpl_blank"));
  const { cookie } = await call("GET", "/data?scope=app");
  ok(await call("POST", "/auth/sign-out", {}));
  is(401, await browser()("GET", "/data?scope=app", undefined, { cookie }));
});

test("wrong passwords, weak passwords and used links get the answers the pages expect", async () => {
  await signUp("two@a.example");
  const call = browser();
  is(401, await call("POST", "/auth/sign-in/email", { email: "two@a.example", password: "nope nope" }));
  is(401, await call("POST", "/auth/sign-in/email", { email: "nobody@a.example", password: "nope nope" }));
  is(422, await call("POST", "/auth/sign-up/email", { name: "X", email: "weak@a.example", password: "short", businessName: "X" }));
  is(410, await call("GET", "/auth/verify-email?token=rubbish"));

  // The answer is the same whether or not the account exists.
  const known = ok(await call("POST", "/auth/request-password-reset", { email: "two@a.example" }));
  assert.deepEqual(known, ok(await call("POST", "/auth/request-password-reset", { email: "nobody@a.example" })));
  const token = tokenIn(await mailTo("two@a.example", "reset-password"));
  is(422, await call("POST", "/auth/reset-password", { token, newPassword: "short" }));
  ok(await call("POST", "/auth/reset-password", { token, newPassword: "brand new pass" }));
  is(410, await call("POST", "/auth/reset-password", { token, newPassword: "brand new pass 2" }));
  is(401, await call("POST", "/auth/sign-in/email", { email: "two@a.example", password: "correct horse" }));
  ok(await call("POST", "/auth/sign-in/email", { email: "two@a.example", password: "brand new pass" }));
  is(422, await call("POST", "/auth/change-password", { currentPassword: "wrong", newPassword: "another pass", revokeOtherSessions: true }));
  ok(await call("POST", "/auth/change-password", { currentPassword: "brand new pass", newPassword: "another pass", revokeOtherSessions: true }));
  ok(await call("GET", "/data?scope=app"));
});

test("nobody can give themselves admin rights or a paid plan", async () => {
  const call = browser();
  await call("POST", "/auth/sign-up/email", { name: "Sly", email: "sly@a.example", password: "correct horse", businessName: "Sly", role: "admin", suspended: false });
  await call("POST", "/auth/sign-up/email", { name: "Sly", email: "sly@a.example", password: "correct horse", businessName: "Sly" });
  await call("POST", "/auth/update-user", { role: "admin" });
  const data = ok(await call("GET", "/data?scope=app"));
  assert.equal(data.me.admin, false);
  is(403, await call("GET", "/data?scope=admin"));
  is(403, await call("PUT", "/data/platform", { ...data.platform }));
  is(403, await call("PUT", `/data/templates/${data.templates[0].id}`, { ...data.templates[0], name: "Hacked" }));
  is(401, await browser()("POST", "/admin/sign-in", { email: "sly@a.example", password: "correct horse" }));
  assert.equal(ok(await call("PUT", "/data/settings", { ...data.settings, plan: "business" })).plan, "free");
});

test("pages need a session, and changes must come from the site", async () => {
  for (const [page, to] of [["/dashboard", "/login"], ["/quotes/x/edit", "/login"], ["/admin", "/admin-login"], ["/admin/users", "/admin-login"]]) {
    const res = await fetch(site.url + page, { redirect: "manual" });
    assert.equal(res.status, 307, page);
    assert.equal(new URL(res.headers.get("location"), site.url).pathname, to);
  }
  const call = await signUp("origin@a.example");
  const { brand } = ok(await call("GET", "/data?scope=app"));
  is(403, await call("PUT", "/data/brand", brand, { Origin: "https://evil.example" }));
  is(403, await call("POST", "/auth/sign-out", {}, { Origin: "https://evil.example" }));
  for (const [m, p] of [["GET", "/data?scope=app"], ["GET", "/data?scope=admin"], ["PUT", "/data/brand"], ["DELETE", "/data/quotes/x"], ["POST", "/quotes/x/send"]])
    is(401, await browser()(m, p, m === "GET" || m === "DELETE" ? undefined : brand));
});

test("a new email address works only after its link is opened", async () => {
  const call = await signUp("old@a.example");
  const { settings } = ok(await call("GET", "/data?scope=app"));
  assert.equal(ok(await call("PUT", "/data/settings", { ...settings, fullName: "New Name", email: "fresh@a.example" })).email, "old@a.example");
  const token = tokenIn(await mailTo("fresh@a.example", "confirm-email"));
  ok(await call("GET", `/auth/verify-email?token=${encodeURIComponent(token)}`));
  const after = ok(await call("GET", "/data?scope=app"));
  assert.equal(after.settings.email, "fresh@a.example");
  assert.equal(after.settings.fullName, "New Name");
});

/* ---------- Quotations ---------- */

test("one business cannot see or change another's records", async () => {
  const [a, b] = [await signUp("iso-a@a.example", "A"), await signUp("iso-b@a.example", "B")];
  const q = await newQuote(a);
  const person = { id: uid("cl"), name: "Secret", company: "", email: "", phone: "", address: "", note: "", createdAt: new Date().toISOString() };
  ok(await a("PUT", `/data/clients/${person.id}`, person));

  is(404, await save(b, { ...q, title: "Stolen" }));
  ok(await b("DELETE", `/data/quotes/${q.id}`));
  is(404, await b("POST", `/quotes/${q.id}/send`, { to: "x@x.example", subject: "s", message: "m" }));
  is(409, await b("PUT", `/data/clients/${person.id}`, { ...person, name: "Stolen" }));
  ok(await b("DELETE", `/data/clients/${person.id}`));
  is(404, await b("GET", `/public/quotes/${q.id}`)); // drafts are private

  const mine = ok(await a("GET", "/data?scope=app"));
  assert.equal(mine.quotes.find((x) => x.id === q.id).title, q.title);
  assert.equal(mine.clients[0].name, "Secret");
  const theirs = ok(await b("GET", "/data?scope=app"));
  assert.equal(theirs.quotes.length + theirs.clients.length, 0);
});

test("numbers are assigned by the server and never repeat", async () => {
  const call = await signUp("numbers@a.example");
  const { templates, settings } = ok(await call("GET", "/data?scope=app"));
  const made = await Promise.all([1, 2, 3].map(() => save(call, draft(templates[0]))));
  const numbers = made.map((r) => ok(r).number);
  assert.equal(new Set(numbers).size, 3);
  // Lowering the next number skips the ones that are taken.
  ok(await call("PUT", "/data/settings", { ...settings, nextNumber: 1001 }));
  assert.equal(ok(await save(call, draft(templates[0]))).number, "Q-1004");
  const [first, second] = made.map((r) => r.body);
  is(409, await save(call, { ...first, number: second.number, revision: 2 }));
  // The Free plan has five a month.
  ok(await save(call, draft(templates[0])));
  is(403, await save(call, draft(templates[0])));
  is(422, await save(call, draft(templates[0], { id: "q_1" }))); // too easy to guess
});

test("a client opens, asks, picks an option and signs", async () => {
  const call = await signUp("journey@a.example", "Journey Ltd");
  const { brand } = ok(await call("GET", "/data?scope=app"));
  await site.db.collection("businesses").updateOne({ "brand.businessName": "Journey Ltd" }, { $set: { "settings.plan": "pro" } }); // drawn signatures
  ok(await call("PUT", "/data/brand", { ...brand, logo: PNG }));
  const q = await newQuote(call);
  const visitor = browser();
  is(404, await visitor("GET", `/public/quotes/${q.id}`));
  assert.equal(ok(await call("GET", `/public/quotes/${q.id}`)).quote.status, "draft"); // the owner's preview

  const sent = ok(await call("POST", `/quotes/${q.id}/send`, { to: "ada@client.example", subject: "Your quotation", message: "Hello Ada" }));
  assert.equal(sent.status, "sent");
  assert.equal(sent.activity[0].text, "Sent to ada@client.example");
  const mail = await mailTo("ada@client.example", "Hello Ada");
  assert.ok(mail.includes(`${site.url}/q/${q.id}`));
  assert.ok(mail.includes("Journey Ltd via Proffer"));

  // Later Brand kit edits do not reach a sent quotation.
  ok(await call("PUT", "/data/brand", { ...brand, businessName: "Renamed" }));
  const seen = ok(await visitor("GET", `/public/quotes/${q.id}`));
  assert.equal(seen.brand.businessName, "Journey Ltd");
  assert.match(seen.brand.logo, /^\/api\/files\/[0-9a-f]{64}$/);
  const image = await fetch(site.url + seen.brand.logo);
  assert.equal(image.headers.get("content-type"), "image/png");
  assert.equal(seen.quote.internalNote, "");
  assert.deepEqual(seen.quote.activity, []);
  assert.ok(!JSON.stringify(seen).includes("secret margin"));
  for (const hidden of ["businessId", "editedBy", "evidence", "version"]) assert.ok(!(hidden in seen.quote), hidden);

  ok(await respond(visitor, q, { kind: "viewed" }));
  ok(await respond(visitor, q, { kind: "message", text: "Is hosting included?" }));
  await mailTo("journey@a.example", "asked a question");

  // An old tab saves the whole quotation without the question. The question must survive.
  const kept = ok(await save(call, { ...sent, archived: false, internalNote: "changed", revision: sent.revision + 1 }));
  assert.equal(kept.messages.length, 1);
  assert.equal(kept.status, "viewed");
  const reply = { id: uid("ms"), from: "business", author: "Faked", text: "Yes, for a year.", at: new Date().toISOString() };
  const faked = { id: uid("ms"), from: "client", author: "Ada", text: "I agree to everything", at: new Date().toISOString() };
  const replied = ok(await save(call, { ...kept, messages: [...kept.messages, reply, faked] }));
  assert.deepEqual(replied.messages.map((m) => [m.from, m.author]), [["client", "Ada Client"], ["business", "Journey Ltd"]]);
  await mailTo("ada@client.example", "Yes, for a year.");

  const option = replied.items.find((i) => i.optional).id;
  is(409, await respond(visitor, q, accept(replied, { revision: replied.revision - 1 })));
  is(409, await respond(visitor, q, accept(replied, { total: 1 })));
  is(422, await respond(visitor, q, accept(replied, { name: "  " })));
  const done = ok(await respond(visitor, q, accept(replied, { mode: "drawn", signature: PNG, optionalItemIds: [option], total: total(replied, [option]) })));
  assert.equal(done.status, "accepted");
  assert.match(done.acceptance.signature, /^\/api\/files\//);
  await mailTo("journey@a.example", "accepted");

  const stored = await site.db.collection("quotes").findOne({ _id: q.id });
  assert.equal(stored.evidence.total, total(replied, [option]));
  assert.ok(stored.evidence.ip.startsWith("203.0.113."));

  const mine = ok(await call("GET", "/data?scope=app"));
  const final = mine.quotes[0];
  assert.equal(final.views, 1);
  assert.deepEqual(mine.notices.map((n) => n.text.split(" Q-")[0]), ["Ada Client accepted", "Ada Client asked a question on", "Ada Client opened"]);

  // Locked for good.
  is(409, await save(call, { ...final, title: "Changed after signing", revision: final.revision + 1 }));
  is(409, await call("DELETE", `/data/quotes/${q.id}`));
  is(409, await call("POST", `/quotes/${q.id}/send`, { to: "a@a.example", subject: "s", message: "m" }));
  is(410, await respond(visitor, q, { kind: "decline", reason: "" }));
  assert.equal(ok(await save(call, { ...final, archived: true })).archived, true);
});

test("an acceptance recorded by the business never looks like a signature", async () => {
  const call = await signUp("manual@a.example", "Manual Ltd");
  const q = await sentQuote(call);
  const forged = { name: "Ada Client", at: new Date().toISOString(), mode: "typed" };
  const saved = ok(await save(call, { ...q, status: "accepted", acceptance: forged }));
  assert.equal(saved.acceptance.mode, "manual");
  assert.equal(saved.acceptance.name, "Manual Ltd");
  const second = await newQuote(call);
  is(409, await save(call, { ...second, status: "accepted", acceptance: forged })); // never sent
});

test("two people signing or editing at once cannot overwrite each other", async () => {
  const call = await signUp("race@a.example");
  const q = await sentQuote(call);
  const results = await Promise.all([1, 2, 3, 4].map((n) => respond(browser(), q, accept(q, { name: `Signer ${n}` }))));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 410, 410, 410]);

  const other = await sentQuote(call);
  const edits = await Promise.all(["A", "B"].map((title) => save(call, { ...other, title, revision: other.revision + 1 })));
  assert.deepEqual(edits.map((r) => r.status).sort(), [200, 409]);
  // An edit and a signature at the same moment: whichever is second is refused, never merged.
  const third = await sentQuote(call);
  const [edit, sign] = await Promise.all([
    save(call, { ...third, items: third.items.map((i) => ({ ...i, price: i.price * 2 })), revision: third.revision + 1 }),
    respond(browser(), third, accept(third)),
  ]);
  assert.deepEqual([edit.status, sign.status].sort(), [200, 409]);
});

test("expired quotations need a new date", async () => {
  const call = await signUp("expired@a.example");
  const q = await sentQuote(call, { issueDate: "2026-01-01", validUntil: "2026-01-10" });
  is(410, await respond(browser(), q, accept(q)));
  is(422, await call("POST", `/quotes/${q.id}/send`, { to: "a@a.example", subject: "s", message: "m" }));
  const validUntil = new Date(Date.now() + 864e6).toISOString().slice(0, 10);
  const renewed = ok(await call("POST", `/quotes/${q.id}/send`, { to: "a@a.example", subject: "s", message: "m", validUntil }));
  assert.equal(renewed.revision, q.revision + 1);
  ok(await respond(browser(), q, accept(renewed)));
});

test("a business with many quotations gets them in parts, each one once", async () => {
  const call = await signUp("many@a.example");
  const q = await newQuote(call);
  const copies = await manyQuotes(q, 1100);
  // Two that changed at the same moment, on either side of where a part ends.
  await site.db.collection("quotes").updateMany({ _id: { $in: copies.slice(495, 503).map((x) => x._id) } }, { $set: { updatedAt: copies[495].updatedAt } });
  const first = ok(await call("GET", "/data?scope=app"));
  assert.equal(first.quotes.length, 500);
  assert.equal(first.quotes[0].id, q.id);
  const ids = first.quotes.map((x) => x.id);
  let { older } = first;
  for (let parts = 0; older; parts++) {
    assert.ok(parts < 5);
    const part = ok(await call("GET", `/quotes?after=${encodeURIComponent(older)}`));
    assert.ok(part.quotes.every((x) => !("businessId" in x)));
    ids.push(...part.quotes.map((x) => x.id));
    older = part.older;
  }
  assert.equal(ids.length, 1101);
  assert.equal(new Set(ids).size, 1101);
  const stranger = await signUp("stranger@a.example");
  assert.deepEqual(ok(await stranger("GET", `/quotes?after=${encodeURIComponent(first.older)}`)), { quotes: [], older: null });
  is(400, await call("GET", "/quotes?after=rubbish"));
  is(401, await browser()("GET", "/quotes"));
});

test("a quotation cannot be sent before it is ready", async () => {
  const call = await signUp("ready@a.example");
  const send = (q) => call("POST", `/quotes/${q.id}/send`, { to: "ada@client.example", subject: "Quotation", message: "Hello" });
  const payments = (percent) => ({ id: uid("block"), type: "payment", title: "Payments", hidden: false, milestones: [{ id: uid("ms"), label: "Now", percent }] });
  const good = await newQuote(call);
  const unready = [
    [{ client: { ...good.client, name: "", company: " " } }, /who it is for/],
    [{ items: [] }, /at least one item/],
    [{ blocks: good.blocks.filter((b) => b.type !== "items") }, /Items section/],
    [{ blocks: [...good.blocks, payments(60)] }, /60% now/],
  ];
  for (const [extra, reason] of unready) {
    const q = await newQuote(call, extra);
    assert.match(is(422, await send(q)).message, reason);
    assert.match(is(422, await save(call, { ...q, status: "sent" })).message, reason);
    // Refused quotations do not count towards the 5 a month.
    ok(await call("DELETE", `/data/quotes/${q.id}`));
  }
  // A hidden schedule is not shown to the client, so it does not have to add up.
  const hidden = await newQuote(call, { blocks: [...good.blocks, { ...payments(60), hidden: true }] });
  assert.equal(ok(await send(hidden)).status, "sent");
});

test("catalogue prices keep their currency when the default one changes", async () => {
  const call = await signUp("money@a.example");
  const id = uid("ca");
  ok(await call("PUT", `/data/catalogue/${id}`, { id, name: "Workshop", description: "", category: "", unit: "day", price: 180000, currency: "NGN" }));
  const { settings } = ok(await call("GET", "/data?scope=app"));
  ok(await call("PUT", "/data/settings", { ...settings, currency: "USD" }));
  assert.equal(ok(await call("GET", "/data?scope=app")).catalogue[0].currency, "NGN");
  // Saved before prices had a currency.
  await site.db.collection("catalogue").updateOne({ _id: id }, { $unset: { currency: "" } });
  assert.equal(ok(await call("GET", "/data?scope=app")).catalogue[0].currency, "USD");
});

test("pages carry security headers, and only public ones may be listed by search engines", async () => {
  const page = await fetch(site.url);
  assert.match(page.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal(page.headers.get("x-powered-by"), null);
  assert.match(await page.text(), /og:image/);
  assert.match((await fetch(`${site.url}/api/files/none`)).headers.get("x-content-type-options"), /nosniff/);
  assert.match(await (await fetch(`${site.url}/q/${uid("q")}`)).text(), /<meta name="robots" content="noindex/);
  const map = await (await fetch(`${site.url}/sitemap.xml`)).text();
  assert.ok(map.includes("/privacy") && !map.includes("/dashboard"));
});

test("bad input is refused", async () => {
  const call = await signUp("input@a.example");
  const q = await newQuote(call);
  const next = (extra) => save(call, { ...q, revision: 2, ...extra });
  is(422, await next({ design: { ...q.design, accent: "red}</style><script>alert(1)</script>" } }));
  is(422, await next({ blocks: [{ id: "b", type: "image", title: "", hidden: false, src: "data:image/svg+xml;base64,PHN2Zz4=" }] }));
  is(422, await next({ blocks: [{ id: "b", type: "image", title: "", hidden: false, src: "javascript:alert(1)" }] }));
  is(422, await next({ blocks: [{ id: "b", type: "image", title: "", hidden: false, src: "data:image/png;base64,PHN2Zz4=" }] }));
  is(422, await next({ title: { $gt: "" } }));
  is(422, await next({ taxRate: null }));
  is(400, await call("PUT", `/data/quotes/${q.id}`, "{nope"));
  is(400, await call("PUT", `/data/quotes/${uid("q")}`, q));
  is(413, await next({ internalNote: "x".repeat(4_100_000) }));
  is(404, await call("PUT", "/data/constructor/x", {}));
  is(404, await call("PUT", "/data/metrics", {}));
  is(422, await call("POST", `/quotes/${q.id}/send`, { to: "a@a.example", subject: "x\r\nBcc: all@a.example", message: "m" }));
});

test("people must confirm their address before the site emails for them", async () => {
  const call = await signUp("unconfirmed@a.example", "New", { confirm: false });
  const q = await newQuote(call);
  is(403, await call("POST", `/quotes/${q.id}/send`, { to: "a@a.example", subject: "s", message: "m" }));
  assert.equal(ok(await call("GET", "/data?scope=app")).quotes[0].status, "draft");
});

/* ---------- Teams and admins ---------- */

test("teams: invitations, roles and removal", async () => {
  const owner = await signUp("boss@t.example", "Team Ltd");
  const invite = (email, role = "Viewer") => ({ id: uid("tm"), name: "", email, role, status: "invited" });
  const first = invite("viewer@t.example");
  is(403, await owner("PUT", `/data/team/${first.id}`, first)); // Free has one seat
  await site.db.collection("businesses").updateOne({ "brand.businessName": "Team Ltd" }, { $set: { "settings.plan": "pro" } });
  ok(await owner("PUT", `/data/team/${first.id}`, first));
  const token = tokenIn(await mailTo("viewer@t.example", "accept-invitation"));

  const viewer = browser();
  assert.deepEqual(ok(await viewer("GET", `/auth/invitations/${token}`)), { email: "viewer@t.example", name: "", business: "Team Ltd", role: "Viewer" });
  is(422, await viewer("POST", `/auth/invitations/${token}/accept`, { name: "Vi", password: "short" }));
  ok(await viewer("POST", `/auth/invitations/${token}/accept`, { name: "Vi", password: "correct horse" }));
  is(410, await browser()("GET", `/auth/invitations/${token}`));
  is(410, await browser()("POST", `/auth/invitations/${token}/accept`, { name: "Vi", password: "correct horse" }));

  const q = await newQuote(owner);
  const data = ok(await viewer("GET", "/data?scope=app"));
  assert.equal(data.me.access, "Viewer");
  assert.equal(data.quotes[0].id, q.id);
  is(403, await save(viewer, { ...q, title: "x", revision: 2 }));
  is(403, await viewer("DELETE", `/data/quotes/${q.id}`));
  is(403, await viewer("PUT", "/data/brand", data.brand));
  is(403, await viewer("PUT", "/data/settings", { ...data.settings, taxRate: 0 }));
  is(403, await viewer("PUT", `/data/team/${first.id}`, { ...first, role: "Editor" }));
  ok(await viewer("PUT", "/data/settings", { ...data.settings, role: "Accountant" }));

  const member = data.team.find((t) => t.email === "viewer@t.example");
  ok(await owner("PUT", `/data/team/${member.id}`, { ...member, role: "Editor" }));
  ok(await save(viewer, { ...q, title: "Edited by Vi", revision: 2 }));
  is(403, await viewer("PUT", "/data/brand", data.brand));

  const boss = data.team.find((t) => t.role === "Owner");
  ok(await owner("DELETE", `/data/team/${boss.id}`)); // owners cannot be removed
  ok(await owner("DELETE", `/data/team/${member.id}`));
  is(401, await viewer("GET", "/data?scope=app"));
  ok(await viewer("POST", "/auth/sign-in/email", { email: "viewer@t.example", password: "correct horse" }));
  is(403, await viewer("GET", "/data?scope=app"));
  assert.equal(ok(await owner("GET", "/data?scope=app")).team.length, 1);

  // Someone who already has an account gets a clear answer, and the invitation is not used up.
  await signUp("taken@t.example");
  const second = invite("taken@t.example");
  ok(await owner("PUT", `/data/team/${second.id}`, second));
  const other = tokenIn(await mailTo("taken@t.example", "accept-invitation"));
  is(409, await browser()("POST", `/auth/invitations/${other}/accept`, { name: "T", password: "correct horse" }));
  ok(await browser()("GET", `/auth/invitations/${other}`));
});

test("admins: moderation, suspension, support, invitations and the audit log", async () => {
  const user = await signUp("customer@m.example", "Customer Ltd");
  await signUp("admin@m.example", "Proffer HQ");
  await site.db.collection("user").updateOne({ email: "admin@m.example" }, { $set: { role: "admin" } });
  const admin = browser();
  ok(await admin("POST", "/admin/sign-in", { email: "admin@m.example", password: "correct horse" }));

  // A report takes a link down.
  const q = await sentQuote(user);
  ok(await respond(browser(), q, { kind: "report", reason: "Impersonation", detail: "Not them" }));
  let data = ok(await admin("GET", "/data?scope=admin"));
  const report = data.reports.find((r) => r.quoteNumber === q.number && r.business === "Customer Ltd");
  assert.equal(report.ownerEmail, "customer@m.example");
  ok(await admin("PUT", `/data/reports/${report.id}`, { ...report, status: "removed" }));
  is(404, await browser()("GET", `/public/quotes/${q.id}`));
  is(404, await respond(browser(), q, accept(q)));

  // Support goes both ways, and users cannot pretend to be staff.
  const at = new Date().toISOString();
  const ticket = {
    id: `TK-${random(10).toUpperCase()}`, subject: "Help", category: "Bug", priority: "urgent", status: "resolved", userName: "Fake", userEmail: "fake@x.example",
    createdAt: at, messages: [{ id: "1", from: "admin", author: "Staff", text: "It broke", at }],
  };
  const asked = ok(await user("PUT", `/data/tickets/${ticket.id}`, ticket));
  assert.deepEqual([asked.userEmail, asked.priority, asked.status, asked.messages[0].from], ["customer@m.example", "normal", "open", "user"]);
  const add = (t, from, text) => ({ ...t, messages: [...t.messages, { id: uid("tm"), from, author: "x", text, at }] });
  assert.equal(ok(await user("PUT", `/data/tickets/${ticket.id}`, add(asked, "admin", "fake"))).messages.length, 1);
  assert.equal(ok(await admin("PUT", `/data/tickets/${ticket.id}`, add(asked, "admin", "Fixed now"))).status, "waiting");
  await mailTo("customer@m.example", "Fixed now");
  const stranger = await signUp("stranger@m.example");
  is(404, await stranger("PUT", `/data/tickets/${ticket.id}`, asked));

  // Suspending signs people out and closes their links.
  const live = await sentQuote(user);
  data = ok(await admin("GET", "/data?scope=admin"));
  const row = data.users.find((u) => u.email === "customer@m.example");
  assert.equal(ok(await admin("PUT", `/data/users/${row.id}`, { ...row, status: "suspended" })).status, "suspended");
  is(401, await user("GET", "/data?scope=app"));
  is(403, await user("POST", "/auth/sign-in/email", { email: "customer@m.example", password: "correct horse" }));
  is(404, await browser()("GET", `/public/quotes/${live.id}`));
  ok(await admin("PUT", `/data/users/${row.id}`, { ...row, status: "active", plan: "pro" }));
  ok(await user("POST", "/auth/sign-in/email", { email: "customer@m.example", password: "correct horse" }));
  assert.equal(ok(await user("GET", "/data?scope=app")).settings.plan, "pro");
  const self = data.users.find((u) => u.email === "admin@m.example");
  is(403, await admin("PUT", `/data/users/${self.id}`, { ...self, status: "suspended" }));

  // Inviting an account.
  const person = { ...row, id: uid("u"), name: "Zed", email: "zed@m.example", business: "Zed Ltd", plan: "business", status: "invited" };
  ok(await admin("PUT", `/data/users/${person.id}`, person));
  const token = tokenIn(await mailTo("zed@m.example", "accept-invitation"));

  // Platform switches.
  ok(await admin("PUT", "/data/platform", { ...data.platform, signupsOpen: false, maintenance: true, clientMessages: false }));
  is(403, await browser()("POST", "/auth/sign-up/email", { name: "N", email: "late@m.example", password: "correct horse", businessName: "N" }));
  const zed = browser();
  ok(await zed("POST", `/auth/invitations/${token}/accept`, { name: "Zed", password: "correct horse" }));
  const account = ok(await zed("GET", "/data?scope=app"));
  assert.deepEqual([account.brand.businessName, account.settings.plan, account.me.access], ["Zed Ltd", "business", "Owner"]);
  is(503, await zed("PUT", "/data/brand", account.brand));
  is(403, await respond(browser(), live, { kind: "message", text: "hi" }));
  ok(await respond(browser(), live, accept(live))); // client links keep working
  ok(await admin("PUT", "/data/platform", data.platform));

  // Library templates and announcements.
  is(409, await admin("DELETE", "/data/templates/tpl_blank"));
  const news = { id: uid("an"), title: "Hello", body: "News", audience: "pro", tone: "info", live: true, createdAt: at };
  ok(await admin("PUT", `/data/announcements/${news.id}`, news));
  assert.equal(ok(await user("GET", "/data?scope=app")).announcements.length, 1);
  assert.equal(ok(await stranger("GET", "/data?scope=app")).announcements.length, 0);

  data = ok(await admin("GET", "/data?scope=admin"));
  const actions = data.audit.map((a) => a.action);
  for (const action of ["Removed quotation", "Suspended account", "Restored account", "Invited user", "Changed platform settings", "Published announcement"])
    assert.ok(actions.includes(action), action);
  assert.ok(data.audit.every((a) => a.actor === "Owner of Proffer HQ"));
  assert.ok(data.metrics.totalUsers > 5 && data.metrics.quotesSent > 3);
});

/* ---------- Setup and privacy ---------- */

test("the health page names what is missing, but no values", async () => {
  const res = await browser()("GET", "/health");
  // These tests sell plans without Paystack keys, so those two are missing.
  assert.equal(res.status, 503);
  assert.deepEqual(res.body, { ok: false, database: true, email: { service: "smtp", testing: false }, images: { store: "database", toMove: 0 }, missing: ["PAYSTACK_SECRET_KEY", "PAYSTACK_WEBHOOK_SECRET"] });
});

test("the person in ADMIN_EMAIL becomes an admin once the address is confirmed", async () => {
  const call = await signUp("first.admin@a.example", "HQ", { confirm: false });
  is(403, await call("GET", "/data?scope=admin"));
  is(401, await browser()("POST", "/admin/sign-in", { email: "first.admin@a.example", password: "correct horse" }));
  await site.db.collection("user").updateOne({ email: "first.admin@a.example" }, { $set: { emailVerified: true } });
  ok(await browser()("POST", "/admin/sign-in", { email: "first.admin@a.example", password: "correct horse" }));
  ok(await call("GET", "/data?scope=admin"));
});

test("people can download everything stored about them, and nothing about others", async () => {
  const [a, b] = [await signUp("export@a.example", "Export Ltd"), await signUp("export-other@a.example", "Other Ltd")];
  const { brand } = ok(await a("GET", "/data?scope=app"));
  const { logo } = ok(await a("PUT", "/data/brand", { ...brand, logo: PNG }));
  const q = await sentQuote(a);
  ok(await respond(browser(), q, accept(q)));
  const other = await newQuote(b, { title: "Other's secret" });

  const res = await a("GET", "/account/export");
  const file = ok(res);
  assert.match(res.headers.get("content-disposition"), /attachment/);
  assert.equal(file.account.email, "export@a.example");
  assert.match(file.account.termsVersion, /^\d{4}-\d\d-\d\d$/);
  assert.ok(file.account.termsAcceptedAt && file.account.signIns.length);
  assert.equal(file.business.brand.businessName, "Export Ltd");
  assert.equal(file.quotations.length, 1);
  assert.ok(file.quotations[0].signatureEvidence.ip);
  assert.ok(file.images.includes(logo));
  assert.match((await fetch(site.url + logo)).headers.get("cache-control"), /^private/);
  const text = JSON.stringify(file);
  for (const secret of [other.id, "Other's secret", "export-other", "password", "businessId"]) assert.ok(!text.includes(secret), secret);
  is(401, await browser()("GET", "/account/export"));
  is(403, await a("GET", "/admin/users/x/export"));
});

test("deleting an account removes the business, but not shared files or other people", async () => {
  const [a, b] = [await signUp("bye@a.example", "Bye Ltd"), await signUp("stays@a.example", "Stays Ltd")];
  const small = PNG.replace("AAAADUlEQVR42mNk", "AAAADUlEQVR42mNj");
  const [mine, theirs] = [ok(await a("GET", "/data?scope=app")), ok(await b("GET", "/data?scope=app"))];
  const shared = ok(await b("PUT", "/data/brand", { ...theirs.brand, logo: PNG })).logo;
  ok(await a("PUT", "/data/brand", { ...mine.brand, logo: PNG }));
  const image = mine.templates.find((t) => t.id === "tpl_web").blocks.concat({ id: uid("b"), type: "image", title: "", hidden: false, src: small });
  const q = await newQuote(a, { blocks: image });
  const own = q.blocks.at(-1).src;
  assert.match(own, /^\/api\/files\//);
  ok(await save(a, { ...q, status: "sent" }));
  const user = await site.db.collection("user").findOne({ email: "bye@a.example" });
  const id = String(user._id);
  const { businessId } = await site.db.collection("members").findOne({ _id: id });
  await site.db.collection("payments").insertOne({ _id: "PF-bye", businessId, userName: "Owner of Bye Ltd", plan: "pro", amount: 1, method: "", status: "paid", at: new Date().toISOString() });

  await site.db.collection("businesses").updateOne({ _id: businessId }, { $set: { "settings.plan": "pro" } });
  const seat = uid("tm");
  ok(await a("PUT", `/data/team/${seat}`, { id: seat, name: "", email: "mate@a.example", role: "Editor", status: "invited" }));
  const mate = browser();
  ok(await mate("POST", `/auth/invitations/${tokenIn(await mailTo("mate@a.example", "accept-invitation"))}/accept`, { name: "Mate", password: "correct horse" }));
  assert.equal(ok(await mate("GET", "/account/export")).business, undefined);

  is(422, await a("POST", "/account/delete", { password: "wrong password" }));
  is(422, await a("POST", "/account/delete", {}));
  is(403, await a("POST", "/account/delete", { password: "correct horse" }, { Origin: "https://evil.example" }));
  ok(await a("GET", "/data?scope=app"));
  ok(await a("POST", "/account/delete", { password: "correct horse" }));
  await mailTo("bye@a.example", "was deleted");
  await mailTo("mate@a.example", "deleted the business");
  // Team members keep their own accounts, with nothing of the old business in them.
  const fresh = ok(await mate("GET", "/data?scope=app"));
  assert.equal(fresh.quotes.length, 0);
  assert.equal(fresh.me.access, "Owner");

  is(401, await a("GET", "/data?scope=app"));
  is(401, await browser()("POST", "/auth/sign-in/email", { email: "bye@a.example", password: "correct horse" }));
  is(404, await browser()("GET", `/public/quotes/${q.id}`));
  assert.equal((await fetch(site.url + own)).status, 404);
  assert.equal((await fetch(site.url + shared)).status, 200);
  for (const name of ["businesses", "members", "quotes", "clients", "catalogue", "templates", "invitations", "notices", "tickets"])
    assert.equal(await site.db.collection(name).countDocuments({ $or: [{ businessId }, { userId: id }, { _id: { $in: [id, businessId] } }] }), 0, name);
  for (const name of ["session", "account"]) assert.equal(await site.db.collection(name).countDocuments({ userId: user._id }), 0, name);
  assert.equal((await site.db.collection("payments").findOne({ _id: "PF-bye" })).userName, "Deleted account");
  ok(await b("GET", "/data?scope=app"));
  await site.db.collection("payments").deleteOne({ _id: "PF-bye" });
  // The address is free to use again.
  await signUp("bye@a.example", "Bye Again");
});

test("admins can answer privacy requests, but cannot delete another admin", async () => {
  const admin = await signUp("dpo@a.example", "HQ 2");
  await site.db.collection("user").updateOne({ email: "dpo@a.example" }, { $set: { role: "admin" } });
  const call = await signUp("forget@a.example", "Forget Ltd");
  const { users } = ok(await admin("GET", "/data?scope=admin"));
  const [me, them] = ["dpo@a.example", "forget@a.example"].map((e) => users.find((u) => u.email === e));
  ok(await admin("PUT", `/data/users/${them.id}`, { ...them, note: "Asked by email" }));
  assert.equal(ok(await admin("GET", `/admin/users/${them.id}/export`)).account.email, "forget@a.example");
  is(403, await call("DELETE", `/data/users/${me.id}`));
  is(403, await admin("DELETE", `/data/users/${me.id}`));
  is(403, await admin("POST", "/account/delete", { password: "correct horse" }));
  ok(await admin("DELETE", `/data/users/${them.id}`));
  is(401, await call("GET", "/data?scope=app"));
  is(404, await admin("GET", `/admin/users/${them.id}/export`));
  const log = JSON.stringify(ok(await admin("GET", "/data?scope=admin")).audit);
  assert.ok(log.includes("Deleted account") && !log.includes("Forget Ltd"));
});

test("repeated sign-in attempts are stopped", async () => {
  const call = browser();
  const results = [];
  for (let i = 0; i < 12; i++) results.push((await call("POST", "/auth/sign-in/email", { email: "one@a.example", password: `guess ${i}` })).status);
  assert.equal(results.at(-1), 429);
});

test("nothing failed on the server along the way", () => {
  assert.ok(!/Error|⨯/.test(site.log), site.log);
});
