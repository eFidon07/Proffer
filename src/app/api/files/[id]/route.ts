import { openImage } from "@/server/files";
import { route } from "@/server/http";

/** Logos, images and signatures. The address is the file's hash, so it never changes and cannot be guessed. */
export const GET = route(async (_req, { params }: RouteContext<"/api/files/[id]">) => {
  const { type, data } = await openImage((await params).id);
  return new Response(data as BodyInit, {
    headers: {
      "Content-Type": type,
      // Kept by the browser only. A shared cache would go on serving an image after it was deleted.
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
