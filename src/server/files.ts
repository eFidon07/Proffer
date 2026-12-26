import "server-only";
import { createHash } from "node:crypto";
import { Binary } from "mongodb";
import type { Each } from "./daily";
import { getDb, type StoredFile } from "./db";
import { HttpError } from "./http";
import { report } from "./report";
import { currentStore, storeNamed, type StoreName } from "./storage";

/** Images arrive inside records as data URLs. Anything matching this may be stored. */
export const dataUrl = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+=*)$/;
export const fileUrl = /^\/api\/files\/[0-9a-f]{64}$/;

const looksRight: Record<string, (b: Buffer) => boolean> = {
  "image/png": (b) => b.subarray(1, 4).toString("latin1") === "PNG",
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8,
  "image/webp": (b) => b.subarray(8, 12).toString("latin1") === "WEBP",
};

/**
 * Moves every image in `value` out to the image store and leaves its address behind, so records
 * stay small. The address is the file's hash: the same logo is stored once, and nobody can guess it.
 */
export async function storeImages<T>(value: T): Promise<T> {
  const found = new Map<string, { type: string; data: Buffer }>();
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      const match = v.startsWith("data:") && dataUrl.exec(v);
      if (!match) return v;
      const data = Buffer.from(match[2], "base64");
      if (!looksRight[match[1]](data)) throw new HttpError(422, "One of the images could not be read. Try a PNG or JPG.");
      const id = createHash("sha256").update(match[1]).update(data).digest("hex");
      found.set(id, { type: match[1], data });
      return `/api/files/${id}`;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  const result = walk(value) as T;
  if (found.size) await Promise.all([...found].map(([id, f]) => add(id, f.type, f.data)));
  return result;
}

/** Long enough for someone to undo a change and want the old picture back. */
const later = () => new Date(Date.now() + 7 * 86_400_000);

/** Puts an image in the store that is in use, and returns what to write down about it. */
async function place(id: string, type: string, data: Uint8Array): Promise<Pick<StoredFile, "store" | "key" | "data">> {
  const store = currentStore();
  if (store === "database") return { store, data: new Binary(data) };
  // The database's name keeps test and live images apart when they share an account.
  const key = `${(await getDb()).db.databaseName}/${id}`;
  await storeNamed(store)!.put(key, type, data);
  return { store, key };
}

async function add(id: string, type: string, data: Buffer) {
  const { files } = await getDb();
  // Checked later, in case the record it came with is never saved.
  const check = later();
  if (await files.findOneAndUpdate({ _id: id }, { $set: { check } }, { projection: { _id: 1 } })) return;
  let placed;
  try {
    placed = await place(id, type, data);
  } catch (e) {
    report("An image could not be stored.", e);
    throw new HttpError(503, "The image could not be saved. Try again in a moment.");
  }
  await files.updateOne({ _id: id }, { $setOnInsert: { type, createdAt: new Date(), check, ...placed } }, { upsert: true });
}

async function read(file: StoredFile): Promise<Uint8Array | null> {
  if (file.data) return new Uint8Array(file.data.buffer);
  const store = file.store && file.store !== "database" ? storeNamed(file.store) : null;
  if (!store) throw new Error(`An image is in ${file.store}, but the values for it are not set.`);
  return store.get(file.key!, file.type);
}

async function removeCopy(file: StoredFile) {
  if (!file.key || !file.store || file.store === "database") return;
  const store = storeNamed(file.store);
  if (!store) throw new Error(`An image is in ${file.store}, but the values for it are not set.`);
  await store.remove(file.key);
}

/** An image for /api/files, wherever it is kept. */
export async function openImage(id: string) {
  const file = await (await getDb()).files.findOne({ _id: id });
  const data = file && (await read(file));
  if (!data) throw new HttpError(404, "This image no longer exists.");
  return { type: file.type, data };
}

const address = /\/api\/files\/([0-9a-f]{64})/g;

/** The ids of every stored image that `value` mentions. */
export const imagesIn = (value: unknown) => [...new Set([...JSON.stringify(value ?? null).matchAll(address)].map((m) => m[1]))];

/** Deletes an image if nothing uses it. The same file can belong to several records. */
async function removeIfUnused(file: StoredFile) {
  const d = await getDb();
  const url = `/api/files/${file._id}`;
  const inContent = [{ "blocks.src": url }];
  const used =
    (await d.quotes.findOne({ $or: [...inContent, { "brand.logo": url }, { "acceptance.signature": url }] }, { projection: { _id: 1 } })) ??
    (await d.businesses.findOne({ "brand.logo": url }, { projection: { _id: 1 } })) ??
    (await d.templates.findOne({ $or: [...inContent, { "sampleBrand.logo": url }] }, { projection: { _id: 1 } }));
  if (used) {
    await d.files.updateOne({ _id: file._id }, { $unset: { check: "" } });
    return;
  }
  await removeCopy(file);
  await d.files.deleteOne({ _id: file._id });
}

/** Call this after deleting something that held images. Any that cannot be removed now are tried again by the daily job. */
export async function removeUnusedImages(ids: string[]) {
  if (!ids.length) return;
  const { files } = await getDb();
  await files.updateMany({ _id: { $in: ids } }, { $set: { check: new Date() } });
  const waiting = await files.find({ _id: { $in: ids } }, { projection: { data: 0 } }).toArray();
  for (let i = 0; i < waiting.length; i += 10)
    await Promise.all(waiting.slice(i, i + 10).map((f) => removeIfUnused(f).catch((e: unknown) => report("An image could not be deleted.", e))));
}

/** Call this after changing something that held images. Those it no longer has are deleted a week later, unless something uses them by then. */
export async function releaseImages(before: unknown, after: unknown) {
  const kept = new Set(imagesIn(after));
  const gone = imagesIn(before).filter((id) => !kept.has(id));
  if (gone.length) await (await getDb()).files.updateMany({ _id: { $in: gone } }, { $set: { check: later() } });
}

/* ---------- Moving to another store ---------- */

const elsewhere = () => {
  const store = currentStore();
  return store === "database" ? { store: { $in: ["r2", "cloudinary"] as StoreName[] } } : { store: { $ne: store } };
};

/** Where new images go, and how many older ones still have to follow. */
export const imageStatus = async () => ({ store: currentStore(), toMove: await (await getDb()).files.countDocuments(elsewhere()) });

async function move(file: StoredFile) {
  const { files } = await getDb();
  const data = await read(file);
  if (!data) throw new Error(`An image is missing from ${file.store}.`);
  const placed = await place(file._id, file.type, data);
  const { matchedCount } = await files.updateOne({ _id: file._id }, placed.data ? { $set: placed, $unset: { key: "" } } : { $set: placed, $unset: { data: "" } });
  // Deleted while it was being moved, so the new copy goes too.
  await removeCopy(matchedCount ? file : { ...file, ...placed });
}

/** Deletes images that were replaced or never used, finishes deletions that failed, and moves images after the store was changed. */
export async function dailyFiles(each: Each) {
  const { files } = await getDb();
  await each("images checked", files.find({ check: { $lte: new Date() } }, { projection: { data: 0 } }), removeIfUnused);
  const lost = (["r2", "cloudinary"] as const).filter((name) => name !== currentStore() && !storeNamed(name));
  for (const store of lost)
    if (await files.findOne({ store }, { projection: { _id: 1 } })) report(`Images are still in ${store}, but the values for it are not set. Put them back until /api/health says that nothing is left to move.`);
  await each("images moved", files.find({ $and: [elsewhere(), { store: { $nin: lost } }] }), move);
}
