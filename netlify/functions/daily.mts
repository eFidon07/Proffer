/**
 * Starts the daily job. Netlify stops a scheduled function after 30 seconds, so the job works in short turns:
 * every ten minutes from 7:00 to 8:50 UTC, which is 8:00 to 9:50 in Lagos. Each turn carries on where the last
 * one stopped, and does nothing once the day's work is done. Previews never run it.
 */
export default async function daily() {
  const site = process.env.URL || process.env.NEXT_PUBLIC_SITE_URL;
  const res = await fetch(`${site}/api/jobs/daily`, {
    headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    // The job runs on its own, so it finishes even if this stops waiting for the answer.
    signal: AbortSignal.timeout(28_000),
  });
  console.log(`Daily job: ${res.status} ${await res.text()}`);
  if (!res.ok) throw new Error(`The daily job answered ${res.status}. Check CRON_SECRET, then the site's own log.`);
}

export const config = { schedule: "*/10 7-8 * * *" };
