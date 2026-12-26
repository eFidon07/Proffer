import { getDb } from "@/server/db";
import { HttpError, route } from "@/server/http";

/** Logos, images and signatures. The address is the file's hash, so it never changes and cannot be guessed. */
export const GET = route(async (_req, { params }: RouteContext<"/api/files/[id]">) => {
  const file = await (await getDb()).files.findOne({ _id: (await params).id });
  if (!file) throw new HttpError(404, "This image no longer exists.");
  return new Response(new Uint8Array(file.data.buffer), {
    headers: {
      "Content-Type": file.type,
      // Kept by the browser only. A shared cache would go on serving an image after it was deleted.
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
