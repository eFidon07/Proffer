// Looks at the live site from outside, as a visitor would:  npm run check-live -- https://your-site.com
// It signs in as nobody, sends nothing and changes nothing.
import { resolveTxt } from "node:dns/promises";

const address = process.argv[2] || process.env.NEXT_PUBLIC_SITE_URL;
if (!address || !URL.canParse(address)) {
  console.error("Say which site to check: npm run check-live -- https://your-site.com");
  process.exit(1);
}
const { origin, host, hostname, protocol } = new URL(address);
const local = hostname === "localhost";
let failed = 0;
const say = (mark, name, text) => console.log(`${mark} ${name.padEnd(16)} ${text}`);
const need = (ok, message) => {
  if (!ok) throw new Error(message);
};
const get = (path, options) => fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(20_000), ...options });
async function check(name, run) {
  try {
    say("\u2713", name, await run());
  } catch (e) {
    failed++;
    say("\u2717", name, e.cause?.code ?? e.message);
  }
}

await check("Health", async () => {
  const res = await get("/api/health");
  const body = await res.json().catch(() => null);
  need(body, `/api/health answered ${res.status}, not a report`);
  need(body.database, "the database does not answer");
  need(body.ok, `missing: ${body.missing.join(", ")}`);
  return "the database answers and every setting is there";
});
await check("Not a demo", async () => {
  for (const path of ["/dashboard", "/admin"]) {
    const res = await get(path);
    need([302, 303, 307, 308].includes(res.status) && /login/.test(res.headers.get("location") ?? ""), `${path} opens without signing in. Is this a demo build?`);
  }
  return "/dashboard and /admin send visitors to sign in";
});
await check("Private data", async () => {
  for (const scope of ["app", "admin"]) need((await get(`/api/data?scope=${scope}`)).status === 401, `/api/data?scope=${scope} answers people who are not signed in`);
  const foreign = await get("/api/data/brand", { method: "PUT", body: "{}", headers: { "Content-Type": "application/json", Origin: "https://elsewhere.example" } });
  need(foreign.status === 403, "changes from other sites are not refused");
  return "closed to strangers and to other sites";
});
const home = await get("/").then((r) => r.text().then((html) => ({ headers: r.headers, html })), () => ({ headers: new Headers(), html: "" }));
if (local) say("-", "HTTPS", "not checked on localhost");
else
  await check("HTTPS", async () => {
    need(protocol === "https:", "give the address that starts with https://");
    const res = await fetch(`http://${host}/`, { redirect: "manual", signal: AbortSignal.timeout(20_000) });
    need(res.headers.get("location")?.startsWith("https://"), "http:// does not move people to https://");
    need(home.headers.has("strict-transport-security"), "browsers are not told to stay on https://");
    return "http:// leads to https://";
  });
await check("Security headers", () => {
  for (const name of ["content-security-policy", "x-content-type-options", "referrer-policy"]) need(home.headers.has(name), `${name} is missing`);
  return "in place";
});
await check("Search engines", async () => {
  const robots = await (await get("/robots.txt")).text();
  need(!/^Disallow: \/$/m.test(robots) && !/noindex/.test(home.headers.get("x-robots-tag") ?? ""), "told to stay away. That is right for staging, but not for the live site");
  need(robots.includes(`${origin}/sitemap.xml`), `robots.txt names another address. Set NEXT_PUBLIC_SITE_URL to ${origin} and deploy again`);
  return "may list the public pages";
});
await check("Sharing image", async () => {
  const image = /<meta property="og:image" content="([^"]+)"/.exec(home.html)?.[1]?.replaceAll("&amp;", "&");
  need(image, "the home page has none");
  need(new URL(image).origin === origin, `its address is ${new URL(image).origin}. Set NEXT_PUBLIC_SITE_URL to ${origin} and deploy again`);
  const res = await fetch(image, { signal: AbortSignal.timeout(20_000) });
  need(res.ok && res.headers.get("content-type")?.startsWith("image/"), "it does not open");
  return "opens";
});
await check("Support email", () => {
  const mail = /mailto:([^"?]+)/.exec(home.html)?.[1];
  need(mail && !mail.endsWith(".example"), `${mail ?? "none"} is not a real address. Change it in src/lib/site.ts`);
  return mail;
});
await check("Legal pages", async () => {
  const pages = await Promise.all(["/terms", "/privacy"].map(async (p) => (await get(p)).text()));
  // Only what people read: scripts hold brackets of their own.
  const text = pages.map((html) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ")).join(" ");
  const gaps = [...new Set(text.match(/\[[a-z][a-z ]+\]/g) ?? [])].filter((x) => x !== "[brackets]");
  need(!gaps.length, `still to fill in: ${gaps.join(", ")}. See src/lib/site.ts`);
  need(!text.includes("This is a draft"), "they still say that they are drafts");
  return "complete, with no draft notice";
});
const domain = process.env.MAIL_FROM?.split("@")[1];
if (!domain || domain === "resend.dev") say("-", "Email domain", "not checked, because MAIL_FROM is not set to your own domain");
else
  await check("Email domain", async () => {
    // A rule on the main domain also covers its subdomains.
    const parent = domain.split(".").slice(-2).join(".");
    const rules = (await Promise.all([domain, parent].map((d) => resolveTxt(`_dmarc.${d}`).catch(() => [])))).flat().map((x) => x.join(""));
    need(rules.some((x) => x.startsWith("v=DMARC1")), `${domain} has no DMARC record. The README says what to add`);
    return `${domain} has a DMARC record`;
  });
console.log(failed ? `\n${failed} to fix. Then go through Part 3 of GO_LIVE.md by hand.` : "\nAll good. Now go through the rest of Part 3 of GO_LIVE.md by hand.");
process.exitCode = failed ? 1 : 0;
