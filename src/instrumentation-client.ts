import { errorTracking } from "./lib/scrub";

// Loaded separately, so pages open just as fast, and nothing is downloaded while there is no address to report to.
if (process.env.NEXT_PUBLIC_SENTRY_DSN) void import("@sentry/nextjs").then((s) => s.init(errorTracking));
