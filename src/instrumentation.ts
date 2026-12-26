import type { Instrumentation } from "next";
import { errorTracking } from "./lib/scrub";

export async function register() {
  if (process.env.NEXT_PUBLIC_SENTRY_DSN && process.env.NEXT_RUNTIME === "nodejs") (await import("@sentry/nextjs")).init(errorTracking);
}

/** Errors that no route caught, such as one while drawing a page. */
export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (process.env.NEXT_PUBLIC_SENTRY_DSN) (await import("@sentry/nextjs")).captureRequestError(...args);
};
