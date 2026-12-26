import type { CurrencyCode, LineItem, Quote, QuoteContent, QuoteStatus } from "./types";
import { daysUntil } from "./dates";

export const currencies: Record<CurrencyCode, string> = {
  NGN: "Nigerian naira (₦)",
  USD: "US dollar ($)",
  GBP: "British pound (£)",
  EUR: "Euro (€)",
  GHS: "Ghanaian cedi (GH₵)",
  KES: "Kenyan shilling (KSh)",
  ZAR: "South African rand (R)",
};

export function formatMoney(amount: number, currency: CurrencyCode = "NGN", compact = false) {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : 2,
    minimumFractionDigits: compact || Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const lineTotal = (i: LineItem) => round(i.qty * i.price);
const plurals: Record<string, string> = { person: "people", box: "boxes", copy: "copies", piece: "pieces", design: "designs" };
const countable = /^(unit|day|hour|week|month|year|page|session|project|room|guest|image|item|visit|trip|suit|panel|set|job|station|phase|document|integration|bag|bottle|pack|metre|meter)$/i;

/** “6 days”, “1 day”. Units it does not know, such as kg, are left as typed. */
export function quantity(i: Pick<LineItem, "qty" | "unit">) {
  const unit = i.qty === 1 ? i.unit : (plurals[i.unit.toLowerCase()] ?? (countable.test(i.unit) ? `${i.unit}s` : i.unit));
  return `${i.qty.toLocaleString("en")} ${unit}`.trim();
}

export const isCounted = (i: LineItem) => !i.optional || i.selected;

/** One place for quotation arithmetic: discount first, then tax. */
export function totals(q: Pick<QuoteContent, "items" | "discount" | "taxRate">) {
  const subtotal = round(q.items.filter(isCounted).reduce((s, i) => s + lineTotal(i), 0));
  const rawDiscount = q.discount.type === "percent" ? (subtotal * q.discount.value) / 100 : q.discount.value;
  const discount = round(Math.min(subtotal, Math.max(0, rawDiscount)));
  const tax = round(((subtotal - discount) * q.taxRate) / 100);
  return { subtotal, discount, tax, total: round(subtotal - discount + tax) };
}

/**
 * Splits a total by percentages. Rounds the running total, not each part, so parts that make
 * 100% always add up to the total exactly.
 */
export function splitTotal(total: number, percents: number[]) {
  let percent = 0;
  let paid = 0;
  return percents.map((p) => {
    percent += p;
    const due = round((total * percent) / 100);
    const part = round(due - paid);
    paid = due;
    return part;
  });
}

/** A sent quotation past its validity date is expired, whatever the stored status says. */
export function statusOf(q: Pick<Quote, "status" | "validUntil">): QuoteStatus {
  if ((q.status === "sent" || q.status === "viewed") && daysUntil(q.validUntil) < 0) return "expired";
  return q.status;
}
