import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

const nextConfig: NextConfig = {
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
    throw new Error("NEXT_PUBLIC_API_URL is not set. Set it to your backend's address, or set DEMO_BUILD=1 to build a demo on purpose.");
  return nextConfig;
}
