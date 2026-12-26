/** Sends an error in the browser to the error tracker, if there is one. */
export function reportError(error: unknown) {
  console.error(error);
  if (process.env.NEXT_PUBLIC_SENTRY_DSN) void import("@sentry/nextjs").then((s) => s.captureException(error));
}
