import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

/**
 * Netlify runs the live site and Vercel runs staging. Both know the site's address, so NEXT_PUBLIC_SITE_URL is
 * needed only elsewhere. A localhost address copied from a computer is ignored on both.
 */
function siteAddress(known = "") {
  const given = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  return !given || /^https?:\/\/localhost\b/.test(given) ? known : given;
}

/** What the host says about this deploy. Netlify says it only while building, so it is written into the code here. */
function deploy(): Record<string, string | undefined> {
  const { NETLIFY, VERCEL, CONTEXT, URL, DEPLOY_PRIME_URL, DEPLOY_URL, VERCEL_PROJECT_PRODUCTION_URL: main, VERCEL_URL } = process.env;
  if (NETLIFY) return { DEPLOY_CONTEXT: CONTEXT, DEPLOY_PRIME_URL, DEPLOY_URL, NEXT_PUBLIC_SITE_URL: siteAddress(URL) };
  if (VERCEL) return { DEPLOY_CONTEXT: "staging", ...(VERCEL_URL && { DEPLOY_URL: `https://${VERCEL_URL}` }), NEXT_PUBLIC_SITE_URL: siteAddress(main && `https://${main}`) };
  return {};
}

const nextConfig: NextConfig = {
  env: deploy(),
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string) {
  // Without a backend the site runs on demo data, where any password works. Never let that go live by accident.
  // `next typegen`, part of the type check, also reports itself as a production build.
  const building = phase === PHASE_PRODUCTION_BUILD && !process.argv.includes("typegen");
  if (building && !process.env.NEXT_PUBLIC_API_URL && process.env.DEMO_BUILD !== "1")
    throw new Error("NEXT_PUBLIC_API_URL is not set. Set it to /api, or set DEMO_BUILD=1 to build a demo on purpose.");
  // Lets error reports name the real file and line. Without the token, reports still arrive but are harder to read.
  if (process.env.SENTRY_AUTH_TOKEN && building)
    return withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG, project: process.env.SENTRY_PROJECT, authToken: process.env.SENTRY_AUTH_TOKEN, telemetry: false, silent: true,
    });
  return nextConfig;
}
