import "server-only";
import { after } from "next/server";

/** Logs a problem that someone should look at, and sends it to the error tracker if there is one. */
export function report(message: string, error?: unknown) {
  console.error(message, ...(error === undefined ? [] : [error]));
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
  const send = async () => {
    const Sentry = await import("@sentry/nextjs");
    Sentry.captureException(error ?? new Error(message), { extra: { message } });
    // A serverless function can stop as soon as it has answered.
    await Sentry.flush(2000);
  };
  try {
    after(send);
  } catch {
    void send(); // Not inside a request.
  }
}
