import "server-only";
import { createHash } from "node:crypto";
import { Binary } from "mongodb";
import { getDb } from "./db";
import { HttpError } from "./http";

/** Images arrive inside records as data URLs. Anything matching this may be stored. */
export const dataUrl = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+=*)$/;
export const fileUrl = /^\/api\/files\/[0-9a-f]{64}$/;

const looksRight: Record<string, (b: Buffer) => boolean> = {
  "image/png": (b) => b.subarray(1, 4).toString("latin1") === "PNG",
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8,
  "image/webp": (b) => b.subarray(8, 12).toString("latin1") === "WEBP",
};

/**
 * Moves every image in `value` out to the files collection and leaves its address behind, so records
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
  if (found.size) {
    const { files } = await getDb();
    await files.bulkWrite(
      [...found].map(([_id, f]) => ({
        updateOne: { filter: { _id }, update: { $setOnInsert: { type: f.type, data: new Binary(f.data), createdAt: new Date() } }, upsert: true },
      })),
      { ordered: false },
    );
  }
  return result;
}

const address = /\/api\/files\/([0-9a-f]{64})/g;

/** The ids of every stored image that `value` mentions. */
export const imagesIn = (value: unknown) => [...new Set([...JSON.stringify(value ?? null).matchAll(address)].map((m) => m[1]))];

/** Deletes images that nothing uses any more. The same file can belong to several records, so each one is checked. */
export async function removeUnusedImages(ids: string[]) {
  const d = await getDb();
  for (const id of ids) {
    const url = `/api/files/${id}`;
    const inContent = [{ "blocks.src": url }];
    const used =
      (await d.quotes.findOne({ $or: [...inContent, { "brand.logo": url }, { "acceptance.signature": url }] }, { projection: { _id: 1 } })) ??
      (await d.businesses.findOne({ "brand.logo": url }, { projection: { _id: 1 } })) ??
      (await d.templates.findOne({ $or: [...inContent, { "sampleBrand.logo": url }] }, { projection: { _id: 1 } }));
    if (!used) await d.files.deleteOne({ _id: id });
  }
}
