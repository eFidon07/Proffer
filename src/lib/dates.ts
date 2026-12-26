/** Dates are stored as ISO strings: "2026-01-31" for days, full ISO for timestamps. */
const DAY = 86_400_000;

function toDay(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${String(d.getDate()).padStart(2, "0")}`;
}

export const dayFromNow = (n: number) => toDay(new Date(Date.now() + n * DAY));
export const stampFromNow = (days: number, hours = 0) =>
  new Date(Date.now() + days * DAY + hours * 3_600_000).toISOString();
export const now = () => new Date().toISOString();

function parse(iso: string) {
  return iso.length === 10 ? new Date(`${iso}T00:00:00`) : new Date(iso);
}

export function formatDate(iso: string, style: "short" | "long" = "short") {
  if (!iso) return "Not set";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: style === "long" ? "long" : "short",
    year: "numeric",
  }).format(parse(iso));
}

export function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parse(iso));
}

export function daysUntil(iso: string) {
  return Math.round((parse(iso.slice(0, 10)).getTime() - parse(toDay(new Date())).getTime()) / DAY);
}

/** For use mid-sentence: lowers “Yesterday” but leaves month names alone. */
export const timeAgoInline = (iso: string) => timeAgo(iso).replace(/^(Just|Yesterday)/, (w) => w.toLowerCase());

export function timeAgo(iso: string) {
  const mins = Math.round((Date.now() - parse(iso).getTime()) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  const days = Math.round(mins / 1440);
  if (days === 1) return "Yesterday";
  if (days < 14) return `${days} days ago`;
  return formatDate(iso);
}
