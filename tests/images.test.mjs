// Where images are kept: the database, Cloudinary or R2, and moving between them. Both services are pretend ones.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { PNG, daily, is, newQuote, ok, restart, save, signUp, site, start, stop, uid } from "./helpers.mjs";

const [NAME, PORT] = ["proffer_test_images", 3397];
const DATA = Buffer.from(PNG.split(",")[1], "base64");
const SECRET = "cloudinary-secret";
const sha1 = (text) => createHash("sha1").update(text + SECRET);

const r2 = new Map();
const cloud = new Map();
let broken = "";
const fake = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const url = new URL(req.url, "http://x");
  const reply = (status, data = "") => res.writeHead(status).end(data);
  if (url.pathname.startsWith("/pictures/")) {
    if (broken === "r2") return reply(403, "no");
    if (!/^AWS4-HMAC-SHA256 Credential=r2-key\/\d{8}\/auto\/s3\/aws4_request/.test(req.headers.authorization ?? "")) return reply(403, "unsigned");
    const key = url.pathname.slice("/pictures/".length);
    if (req.method === "PUT") r2.set(key, body);
    if (req.method === "DELETE") return r2.delete(key), reply(204);
    return r2.has(key) ? reply(200, req.method === "PUT" ? "" : r2.get(key)) : reply(404);
  }
  if (broken === "cloudinary") return reply(500, "no");
  const delivery = /^\/demo\/image\/authenticated\/s--(.{8})--\/v1\/((.+)\.png)$/.exec(url.pathname);
  if (delivery) {
    if (delivery[1] !== sha1(delivery[2]).digest("base64url").slice(0, 8)) return reply(401);
    return cloud.has(delivery[3]) ? reply(200, cloud.get(delivery[3])) : reply(404);
  }
  const form = await new Request("http://x", { method: "POST", headers: { "Content-Type": req.headers["content-type"] }, body }).formData();
  const { signature, api_key, file, ...signed } = Object.fromEntries(form);
  const text = Object.keys(signed).sort().map((k) => `${k}=${signed[k]}`).join("&");
  if (api_key !== "cl-key" || signature !== sha1(text).digest("hex") || signed.type !== "authenticated") return reply(401);
  if (url.pathname === "/v1_1/demo/image/upload") cloud.set(signed.public_id, Buffer.from(await file.arrayBuffer()));
  else if (url.pathname === "/v1_1/demo/image/destroy") cloud.delete(signed.public_id);
  else return reply(404);
  reply(200, "{}");
});

let cloudinaryValues, r2Values;
before(async () => {
  await new Promise((done) => fake.listen(0, "127.0.0.1", done));
  const address = `http://127.0.0.1:${fake.address().port}`;
  cloudinaryValues = { CLOUDINARY_CLOUD_NAME: "demo", CLOUDINARY_API_KEY: "cl-key", CLOUDINARY_API_SECRET: SECRET, CLOUDINARY_TEST_URL: address };
  r2Values = { R2_ACCOUNT_ID: "acc", R2_ACCESS_KEY_ID: "r2-key", R2_SECRET_ACCESS_KEY: "r2-secret", R2_BUCKET: "pictures", R2_ENDPOINT: address };
  await start(NAME, PORT);
});
after(async () => {
  await stop();
  fake.close();
});

const health = async () => (await (await fetch(`${site.url}/api/health`)).json());
const picture = (n) => `data:image/png;base64,${Buffer.concat([DATA, Buffer.from([n])]).toString("base64")}`;
const opens = async (url, n) => {
  const res = await fetch(site.url + url);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), Buffer.concat([DATA, Buffer.from([n])]));
};
const withPicture = async (call, n) => {
  const q = await newQuote(call, { blocks: [{ id: uid("b"), type: "image", title: "", hidden: false, src: picture(n) }] });
  return { q, src: q.blocks[0].src };
};

let call, first, second, third;

test("without either service, images stay in the database", async () => {
  call = await signUp("pictures@a.example");
  await site.db.collection("businesses").updateOne({}, { $set: { "settings.plan": "pro" } });
  first = await withPicture(call, 1);
  await opens(first.src, 1);
  assert.deepEqual((await health()).images, { store: "database", toMove: 0 });
  assert.equal(r2.size + cloud.size, 0);
});

test("Cloudinary is used when only its values are set, and older images follow", async () => {
  // R2 is half filled in, so it is not used, and the health page says what is missing.
  await restart(NAME, PORT, { ...cloudinaryValues, R2_BUCKET: "pictures" });
  const state = await health();
  assert.deepEqual(state.images, { store: "cloudinary", toMove: 1 });
  for (const name of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]) assert.ok(state.missing.includes(name));
  second = await withPicture(call, 2);
  assert.equal(cloud.size, 1);
  await opens(first.src, 1);
  await opens(second.src, 2);
  assert.equal((await daily()).body.looked["images moved"], 1);
  assert.equal(cloud.size, 2);
  await opens(first.src, 1);
  assert.equal(await site.db.collection("files").countDocuments({ data: { $exists: true } }), 0);
  assert.equal((await health()).images.toMove, 0);
});

test("R2 comes first when both are set, and addresses stay the same", async () => {
  await restart(NAME, PORT, { ...cloudinaryValues, ...r2Values });
  assert.deepEqual((await health()).images, { store: "r2", toMove: 2 });
  third = await withPicture(call, 3);
  assert.equal(r2.size, 1);
  for (const [i, x] of [first, second, third].entries()) await opens(x.src, i + 1);
  assert.equal((await daily()).body.looked["images moved"], 2);
  assert.deepEqual([r2.size, cloud.size], [3, 0]);
  for (const [i, x] of [first, second, third].entries()) await opens(x.src, i + 1);
  assert.equal((await daily()).body.looked["images moved"], undefined);
});

test("nothing is lost if Cloudinary's values are taken away too early", async () => {
  await restart(NAME, PORT, cloudinaryValues);
  const early = await withPicture(call, 4);
  await restart(NAME, PORT, r2Values);
  assert.equal((await health()).images.toMove, 1);
  const { status, body } = await daily();
  assert.deepEqual([status, body.errors], [200, 0]);
  assert.match(site.log, /Images are still in cloudinary/);
  await restart(NAME, PORT, { ...cloudinaryValues, ...r2Values });
  await daily();
  await opens(early.src, 4);
  assert.deepEqual([r2.size, cloud.size], [4, 0]);
});

test("a shared image stays until its last user is gone, and a failed deletion is tried again", async () => {
  const again = await withPicture(call, 1);
  assert.equal(again.src, first.src);
  ok(await call("DELETE", `/data/quotes/${first.q.id}`));
  await opens(again.src, 1);
  broken = "r2";
  ok(await call("DELETE", `/data/quotes/${again.q.id}`));
  broken = "";
  assert.equal(r2.size, 4);
  assert.equal((await daily()).body.looked["images checked"], 1);
  assert.equal(r2.size, 3);
  assert.equal((await fetch(site.url + again.src)).status, 404);
});

test("an image that cannot be stored is not saved as if it were", async () => {
  broken = "r2";
  const { q } = second;
  const res = is(503, await save(call, { ...q, blocks: [{ ...q.blocks[0], src: picture(9) }], revision: 2 }));
  assert.match(res.message, /could not be saved/);
  broken = "";
  assert.equal((await call("GET", "/data?scope=app")).body.quotes.find((x) => x.id === q.id).blocks[0].src, second.src);
});

test("a replaced picture can be put back for a week, and is deleted after that", async () => {
  const files = site.db.collection("files");
  const idOf = (src) => src.split("/").at(-1);
  const aWeekPasses = () => files.updateMany({ check: { $exists: true } }, { $set: { check: new Date(0) } });
  const change = async (q, src) => ok(await save(call, { ...q, blocks: [{ ...q.blocks[0], src }], revision: q.revision + 1 }));
  let { q, src } = await withPicture(call, 7);
  // Pictures still in use are looked at once, and stay.
  await aWeekPasses();
  await daily();
  await opens(src, 7);
  assert.equal((await files.findOne({ _id: idOf(src) })).check, undefined);

  q = await change(q, picture(8));
  const newer = q.blocks[0].src;
  await daily();
  await opens(src, 7);
  q = await change(q, src); // Undo
  await aWeekPasses();
  await daily();
  await opens(src, 7);
  assert.equal((await fetch(site.url + newer)).status, 404);

  // The same for a logo.
  const { brand } = (await call("GET", "/data?scope=app")).body;
  const old = ok(await call("PUT", "/data/brand", { ...brand, logo: picture(10) })).logo;
  ok(await call("PUT", "/data/brand", { ...brand, logo: null }));
  await opens(old, 10);
  await aWeekPasses();
  await daily();
  assert.equal((await fetch(site.url + old)).status, 404);
});

test("deleting the account empties the store", async () => {
  ok(await call("POST", "/account/delete", { password: "correct horse" }));
  assert.deepEqual([r2.size, cloud.size, await site.db.collection("files").countDocuments()], [0, 0, 0]);
});
