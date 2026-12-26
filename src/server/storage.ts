import "server-only";
import { createHash } from "node:crypto";
import { AwsClient } from "aws4fetch";
import { env } from "./env";

/** A place outside the database that keeps images. Nothing in either is public: visitors get images only through /api/files. */
interface Store {
  put(key: string, type: string, data: Uint8Array): Promise<void>;
  /** Null when the image is not there. */
  get(key: string, type: string): Promise<Uint8Array | null>;
  /** Fine to call for an image that is already gone. */
  remove(key: string): Promise<void>;
}
export type StoreName = "r2" | "cloudinary" | "database";

const options = () => ({ cache: "no-store", signal: AbortSignal.timeout(15_000) }) as const;

async function check(res: Response, what: string) {
  if (!res.ok) throw new Error(`${what} answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res;
}
const bytes = async (res: Response) => new Uint8Array(await res.arrayBuffer());

/* ---------- Cloudflare R2, through its S3 interface ---------- */

function r2(): Store | null {
  const x = env.r2();
  if (!x) return null;
  const client = new AwsClient({ accessKeyId: x.accessKeyId, secretAccessKey: x.secretAccessKey, service: "s3", region: "auto", retries: 2 });
  const url = (key: string) => `${x.endpoint}/${x.bucket}/${key}`;
  return {
    async put(key, type, data) {
      await check(await client.fetch(url(key), { ...options(), method: "PUT", headers: { "Content-Type": type }, body: data as BodyInit }), "R2");
    },
    async get(key) {
      const res = await client.fetch(url(key), options());
      return res.status === 404 ? null : bytes(await check(res, "R2"));
    },
    async remove(key) {
      const res = await client.fetch(url(key), { ...options(), method: "DELETE" });
      if (res.status !== 404) await check(res, "R2");
    },
  };
}

/* ---------- Cloudinary ---------- */

const extension: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

function cloudinary(): Store | null {
  const x = env.cloudinary();
  if (!x) return null;
  const sha1 = (text: string) => createHash("sha1").update(text + x.apiSecret);
  async function call(action: "upload" | "destroy", params: Record<string, string>, file?: Blob) {
    // "authenticated" images open only through an address signed with the secret.
    const signed: Record<string, string> = { ...params, timestamp: String(Math.floor(Date.now() / 1000)), type: "authenticated" };
    const text = Object.keys(signed).sort().map((k) => `${k}=${signed[k]}`).join("&");
    const form = new FormData();
    for (const [k, v] of Object.entries({ ...signed, api_key: x!.apiKey, signature: sha1(text).digest("hex") })) form.set(k, v);
    if (file) form.set("file", file, "image");
    await check(await fetch(`${x!.apiUrl}/v1_1/${x!.cloudName}/image/${action}`, { ...options(), method: "POST", body: form }), "Cloudinary");
  }
  return {
    put: (key, type, data) => call("upload", { public_id: key, overwrite: "true" }, new Blob([data as BlobPart], { type })),
    async get(key, type) {
      const name = `${key}.${extension[type]}`;
      const res = await fetch(`${x.deliveryUrl}/${x.cloudName}/image/authenticated/s--${sha1(name).digest("base64url").slice(0, 8)}--/v1/${name}`, options());
      return res.status === 404 ? null : bytes(await check(res, "Cloudinary"));
    },
    // `invalidate` also clears the copies in Cloudinary's own network.
    remove: (key) => call("destroy", { public_id: key, invalidate: "true" }),
  };
}

/* ---------- Choosing ---------- */

const stores = { r2, cloudinary };

/** Null when the values for this store are not set. */
export const storeNamed = (name: Exclude<StoreName, "database">) => stores[name]();

/** R2 comes first, then Cloudinary. With neither, images stay in the database. */
export const currentStore = (): StoreName => (env.r2() ? "r2" : env.cloudinary() ? "cloudinary" : "database");
