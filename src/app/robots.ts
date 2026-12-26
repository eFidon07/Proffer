import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

/** Only the live site may appear in search results. `DEPLOY_CONTEXT` is empty outside Netlify and Vercel. */
const live = !process.env.DEPLOY_CONTEXT || process.env.DEPLOY_CONTEXT === "production";

/**
 * Quotations, the app and the admin console are kept out of search results by a "noindex" tag on each page.
 * They are not listed here, because a search engine that may not open a page never sees that tag.
 */
export default function robots(): MetadataRoute.Robots {
  if (!live) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: `${site.url}/sitemap.xml` };
}
