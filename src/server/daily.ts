import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { dailyBilling } from "./billing";
import { env } from "./env";
import { HttpError } from "./http";
import { dailyReminders } from "./reminders";
import { report } from "./report";

/** Netlify allows 60 seconds. This leaves room for one slow answer from Paystack, and the next turn does the rest. */
const TIME = 20_000;

const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

/** Runs in short turns every morning. See netlify/functions/daily.mts. Every step records what it did first, so running it again does nothing twice. */
export async function runDaily(req: Request) {
  const secret = env.cronSecret();
  if (!secret || !same(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) throw new HttpError(401, "Not allowed.");
  const end = Date.now() + TIME;
  const looked: Record<string, number> = {};
  let errors = 0;
  let unfinished = false;
  async function each<T>(name: string, items: AsyncIterable<T>, run: (item: T) => Promise<unknown>) {
    for await (const item of items) {
      if (Date.now() > end) {
        unfinished = true;
        return;
      }
      try {
        await run(item);
        looked[name] = (looked[name] ?? 0) + 1;
      } catch (e) {
        errors++;
        report(`Daily job, ${name}:`, e);
      }
    }
  }
  await dailyBilling(each);
  await dailyReminders(each);
  // The last turn starts at 8:50 UTC.
  if (unfinished && new Date().getUTCHours() === 8 && new Date().getUTCMinutes() >= 50) report("The daily job ran out of time. The rest waits until tomorrow.");
  return { looked, errors, unfinished };
}
