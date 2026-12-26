// Saves the whole database to a file:  npm run backup
// Puts a file into an EMPTY database:  npm run restore -- backups/<file>
// Uses MONGODB_URI from .env.local, or from the environment. The file holds personal data, so keep it private.
import { createReadStream, createWriteStream, mkdirSync } from "node:fs";
import { rename } from "node:fs/promises";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";
import { BSON, MongoClient } from "mongodb";

const { EJSON } = BSON;
const [action, file] = process.argv.slice(2);
// Sign-ins, one-time links and attempt counts do not belong in a copy. Without `meta`, the site makes its indexes again.
const skip = new Set(["session", "verification", "limits", "meta"]);
const END = "end of backup";

const fail = (message) => {
  console.error(message);
  process.exit(1);
};
if (!process.env.MONGODB_URI) fail("MONGODB_URI is not set.");
if (action === "restore" && !file) fail("Usage: npm run restore -- backups/<file>");
const client = new MongoClient(process.env.MONGODB_URI);
const db = client.db(client.options.dbName === "test" ? "proffer" : undefined);
const counts = {};

async function* everything() {
  for (const { name, type } of await db.listCollections().toArray()) {
    if (type !== "collection" || skip.has(name) || name.startsWith("system.")) continue;
    for await (const doc of db.collection(name).find()) {
      counts[name] = (counts[name] ?? 0) + 1;
      yield `${EJSON.stringify({ name, doc }, { relaxed: false })}\n`;
    }
  }
  yield `${JSON.stringify({ [END]: counts })}\n`;
}

const lines = () => createInterface({ input: createReadStream(file).on("error", (e) => fail(e.message)).pipe(createGunzip().on("error", () => fail("This file is damaged."))), crlfDelay: Infinity });

try {
  if (action === "backup") {
    mkdirSync("backups", { recursive: true });
    const path = `backups/${db.databaseName}-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.gz`;
    await pipeline(Readable.from(everything()), createGzip(), createWriteStream(`${path}.part`, { mode: 0o600 }));
    await rename(`${path}.part`, path);
    console.log(`Saved "${db.databaseName}" to ${path}`);
  } else if (action === "restore") {
    // Read it all once first, so a damaged file changes nothing.
    let whole = false;
    for await (const line of lines()) whole = line.startsWith(`{"${END}"`);
    if (!whole) fail("This file is not a complete backup.");
    for (const { name } of await db.listCollections().toArray())
      if (await db.collection(name).findOne()) fail(`"${db.databaseName}" is not empty. Name a new database in MONGODB_URI, so nothing is overwritten.`);
    const waiting = {};
    const send = async (name) => {
      await db.collection(name).insertMany(waiting[name]);
      counts[name] = (counts[name] ?? 0) + waiting[name].length;
      waiting[name] = [];
    };
    for await (const line of lines()) {
      if (line.startsWith(`{"${END}"`)) break;
      const { name, doc } = EJSON.parse(line, { relaxed: false });
      (waiting[name] ??= []).push(doc);
      if (waiting[name].length >= 100) await send(name);
    }
    for (const name of Object.keys(waiting)) if (waiting[name].length) await send(name);
    console.log(`Restored ${file} into "${db.databaseName}"`);
  } else fail("Usage: npm run backup, or npm run restore -- backups/<file>");
  console.table(counts);
} finally {
  await client.close();
}
