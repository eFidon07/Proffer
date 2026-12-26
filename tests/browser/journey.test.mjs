// The main journey in a real browser: create, edit, send, accept. Set BROWSERS=chromium,firefox,webkit to choose.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import playwright from "playwright";
import { mailTo, manyQuotes, newQuote, ok, signUp, site, start, stop, tokenIn, uid } from "../helpers.mjs";

const names = (process.env.BROWSERS || "chromium").split(",");
before(() => start("proffer_test_browser", 3417));
after(stop);

for (const [n, name] of names.entries()) {
  test(name, async (t) => {
    const browser = await playwright[name].launch();
    t.after(() => browser.close());
    const problems = [];

    /** A separate person, with their own cookies. Anything the browser complains about fails the test. */
    const open = async (options = {}) => {
      const context = await browser.newContext({ baseURL: site.url, viewport: { width: 1366, height: 900 }, extraHTTPHeaders: { "X-Forwarded-For": `198.51.100.${n + 1}` }, ...options });
      context.setDefaultTimeout(15_000);
      const page = await context.newPage();
      // WebKit says this about our own requests when the test opens another page before they finish. Blocks by the policy read differently.
      const cancelled = (text) => name === "webkit" && text.includes(new URL(site.url).host) && text.endsWith("due to access control checks.");
      page.on("pageerror", (e) => cancelled(e.message) || problems.push(e.message));
      page.on("console", (m) => m.type() === "error" && /content.security.policy|refused to/i.test(m.text()) && problems.push(m.text()));
      return page;
    };
    const signIn = async (page, email) => {
      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill("correct horse");
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL("**/dashboard");
    };
    const saved = (page) => page.getByText("Saved", { exact: true }).waitFor();
    // Next.js keeps the previous page in the document but hidden, so look only at what people can see.
    const seen = (locator) => locator.filter({ visible: true });

    const email = `owner-${name}@acme.example`;
    const owner = await signUp(email);
    const p = await open();
    await signIn(p, email);
    let link = "";

    await t.test("creates and edits a quotation", async () => {
      await p.goto("/quotes/new");
      await p.locator("button[aria-pressed]").filter({ hasText: "Website design" }).click();
      await p.getByRole("button", { name: "Create quotation" }).click();
      await p.waitForURL("**/edit");
      await seen(p.getByLabel("Quotation title")).fill("Shop website");
      await saved(p);
      await p.reload();
      assert.equal(await seen(p.getByLabel("Quotation title")).inputValue(), "Shop website");
    });

    await t.test("moves a section with the keyboard, and undoes it", async () => {
      const order = () => p.locator("[data-panel]").evaluateAll((xs) => xs.map((x) => x.dataset.panel));
      // While a section settles into place, the page holds a second copy of it.
      const becomes = (ids) => p.waitForFunction((want) => [...document.querySelectorAll("[data-panel]")].map((x) => x.dataset.panel).join() === want, ids.join());
      const first = await order();
      await p.locator("[data-panel]").first().getByRole("button", { name: /^Move / }).focus();
      await p.keyboard.press("Space");
      await p.waitForTimeout(300); // The library measures the list before it listens for arrows.
      await p.keyboard.press("ArrowDown");
      await p.waitForTimeout(300);
      await p.keyboard.press("Space");
      await becomes([first[1], first[0], ...first.slice(2)]);
      assert.match(await p.evaluate(() => document.activeElement.ariaLabel ?? ""), /^Move /, "the keyboard stays on the section that moved");
      await p.keyboard.press("Control+z");
      await becomes(first);
      await saved(p);
    });

    await t.test("asks before changing the currency of prices", async () => {
      await p.getByRole("tab", { name: "Details" }).click();
      await seen(p.getByLabel("Currency")).selectOption("USD");
      const box = p.getByRole("dialog");
      await box.getByLabel("How many NGN is 1 USD?").fill("1000");
      await box.getByRole("button", { name: "Convert prices" }).click();
      await box.waitFor({ state: "hidden" });
      await saved(p);
      const { quotes, templates } = ok(await owner("GET", "/data?scope=app"));
      const [before, after] = [templates.find((x) => x.id === quotes[0].templateId).items[0].price, quotes[0].items[0].price];
      assert.equal(quotes[0].currency, "USD");
      assert.equal(after, before / 1000);
    });

    await t.test("does not send without a client, then sends", async () => {
      await p.getByRole("button", { name: "Send", exact: true }).click();
      await p.getByRole("dialog").getByText("Say who it is for").waitFor();
      await p.getByRole("button", { name: "Keep editing" }).click();
      await seen(p.getByLabel("Contact name")).fill("Ada Client");
      await seen(p.getByLabel("Email")).fill(`ada-${name}@client.example`);
      await p.getByRole("button", { name: "Send", exact: true }).click();
      await p.getByRole("button", { name: "Send quotation" }).click();
      await p.getByText("Quotation sent").waitFor();
      link = /http:\/\/localhost:\d+\/q\/q_\w+/.exec(await mailTo(`ada-${name}@client.example`, "Open the quotation"))[0];
    });

    await t.test("the client picks an option and signs on a phone", async () => {
      const c = await open({ viewport: { width: 390, height: 844 } });
      await c.goto(link);
      await c.locator("article").waitFor();
      assert.ok(await c.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the page does not scroll sideways");
      const options = seen(c.locator("article input[type=checkbox]"));
      if (await options.count()) await options.first().click();
      await c.getByRole("button", { name: "Accept", exact: true }).click();
      const box = c.getByRole("dialog");
      await box.getByRole("checkbox", { name: /I accept/ }).check();
      await box.getByRole("button", { name: "Accept and sign" }).click();
      await c.getByText(/Accepted by Ada Client/).waitFor();
    });

    await t.test("the owner sees the signature, and the quotation is locked", async () => {
      await p.goto(link.replace("/q/", "/quotes/"));
      await p.getByText("Ada Client accepted and signed").waitFor();
      await p.goto(`${link.replace("/q/", "/quotes/")}/edit`);
      await p.getByText(/was accepted/).waitFor();
    });

    await t.test("a Viewer sees no buttons that the server would refuse", async () => {
      await site.db.collection("businesses").updateMany({}, { $set: { "settings.plan": "business" } });
      const viewer = `viewer-${name}@acme.example`;
      const id = uid("tm");
      ok(await owner("PUT", `/data/team/${id}`, { id, name: "", email: viewer, role: "Viewer", status: "invited" }));
      const v = await open();
      await v.goto(`/accept-invitation?token=${encodeURIComponent(tokenIn(await mailTo(viewer, "accept-invitation")))}`);
      await v.getByLabel(/name/i).first().fill("Vic Viewer");
      for (const field of await v.locator("input[type=password]").all()) await field.fill("correct horse");
      await v.getByRole("button", { name: /accept|join/i }).click();
      await v.waitForURL("**/dashboard");
      for (const path of ["/dashboard", "/quotes", "/clients", "/catalogue", "/templates", "/brand", link.replace(site.url, "").replace("/q/", "/quotes/")]) {
        await v.goto(path);
        await v.getByRole("heading", { level: 1 }).first().waitFor();
        const names = await seen(v.locator("main").locator("a, button")).evaluateAll((xs) => xs.filter((x) => !x.matches(":disabled")).map((x) => x.textContent.trim() || x.ariaLabel));
        assert.deepEqual(names.filter((x) => /^(new|add|edit|delete|send|save|duplicate|upload|create)\b/i.test(x)), [], path);
      }
      for (const path of ["/quotes/new", `${link.replace(site.url, "").replace("/q/", "/quotes/")}/edit`]) {
        await v.goto(path);
        await v.getByText("You can read this, but not change it").waitFor();
      }
    });

    await t.test("a business with over a thousand quotations can search and open all of them", async () => {
      const busy = `busy-${name}@acme.example`;
      const call = await signUp(busy);
      const copies = await manyQuotes(await newQuote(call), 1100);
      const b = await open();
      await signIn(b, busy);
      // The oldest one is in the last part, so opening it directly has to wait for it.
      await b.goto(`/quotes/${copies.at(-1)._id}`);
      await b.getByRole("heading", { name: "Old job 1100" }).first().waitFor();
      await b.goto("/quotes");
      await b.getByRole("tab", { name: "All 1,101" }).waitFor();
      const rows = seen(b.locator("tbody tr"));
      assert.equal(await rows.count(), 50);
      await b.getByRole("button", { name: "Show 50 more" }).click();
      assert.equal(await rows.count(), 100);
      await seen(b.getByLabel("Search by title, number or client")).fill("Old job 1099");
      await b.getByRole("link", { name: "Old job 1099" }).waitFor();
      assert.equal(await rows.count(), 1);
      // Coming back to the tab refreshes only the newest part. The rest must stay.
      await b.waitForTimeout(2100);
      await Promise.all([b.waitForResponse("**/api/data?scope=app"), b.evaluate(() => window.dispatchEvent(new Event("focus")))]);
      await b.waitForTimeout(300);
      await b.getByRole("tab", { name: "All 1,101" }).waitFor();
    });

    assert.deepEqual(problems, []);
  });
}
