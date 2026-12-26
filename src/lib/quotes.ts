"use client";

import { useApp } from "@/stores/app-store";
import { dayFromNow, now } from "./dates";
import { withBrand } from "./design";
import { clearPrices } from "./money";
import type { ActivityKind, Client, CurrencyCode, Party, Quote, QuoteContent, Template } from "./types";
import { uid } from "./utils";

/** Quotation workflows shared by several screens. They all save through the store. */

const party = (c: Party): Party => ({
  name: c.name, company: c.company, email: c.email, phone: c.phone, address: c.address,
});

export function copyContent(c: QuoteContent): QuoteContent {
  const x = structuredClone({
    title: c.title, currency: c.currency, taxLabel: c.taxLabel, taxRate: c.taxRate,
    discount: c.discount, items: c.items, blocks: c.blocks, design: c.design,
  });
  x.items.forEach((i) => (i.id = uid("item")));
  x.blocks.forEach((b) => (b.id = uid("block")));
  return x;
}

/** Shown until the backend answers with the real number. */
function expectedNumber() {
  const s = useApp.getState().data.settings;
  return `${s.numberPrefix}${s.nextNumber}`;
}

/** Saves a new quotation. Resolves to the stored version, or null if it could not be saved. */
async function create(quote: Quote) {
  const { put } = useApp.getState();
  if (!(await put("quotes", quote))) return null;
  useApp.setState(({ data }) => ({ data: { ...data, settings: { ...data.settings, nextNumber: data.settings.nextNumber + 1 } } }));
  return useApp.getState().data.quotes.find((q) => q.id === quote.id) ?? quote;
}

export const activity = (kind: ActivityKind, text: string) => ({ id: uid("ac"), kind, text, at: now() });

/**
 * Library templates are priced in naira. In any other currency those numbers would be wrong, so the
 * quotation starts without prices. A template you saved yourself keeps its own currency.
 */
export const losesPrices = (t: Template, currency: CurrencyCode) => !t.own && t.currency !== currency;

export function createQuote(template: Template, opts: { client?: Client; title?: string; useBrand: boolean }) {
  const { data } = useApp.getState();
  const content = copyContent(template);
  const quote: Quote = {
    ...content,
    title: opts.title?.trim() || content.title,
    ...(losesPrices(template, data.settings.currency) && clearPrices(content, data.settings.currency)),
    taxLabel: data.settings.taxLabel,
    taxRate: data.settings.taxRate,
    design: opts.useBrand ? withBrand(content.design, data.brand) : content.design,
    blocks: content.blocks.map((b) =>
      b.title === "Terms" && data.brand.defaultTerms ? { ...b, body: data.brand.defaultTerms } : b,
    ),
    id: uid("q"),
    number: expectedNumber(),
    clientId: opts.client?.id ?? "",
    client: opts.client ? party(opts.client) : { name: "", company: "", email: "", phone: "", address: "" },
    status: "draft",
    issueDate: dayFromNow(0),
    validUntil: dayFromNow(data.settings.validityDays),
    templateId: template.id,
    views: 0,
    activity: [activity("created", `Created from “${template.name}”`)],
    messages: [],
    revision: 1,
    internalNote: "",
    archived: false,
    createdAt: now(),
    updatedAt: now(),
  };
  return create(quote);
}

export function duplicateQuote(q: Quote) {
  const { data } = useApp.getState();
  const copy: Quote = {
    ...structuredClone(q),
    ...copyContent(q),
    // A copy is their own work, so it does not count as using the template again.
    templateId: undefined,
    id: uid("q"),
    number: expectedNumber(),
    title: `${q.title} (copy)`,
    status: "draft",
    issueDate: dayFromNow(0),
    validUntil: dayFromNow(data.settings.validityDays),
    views: 0,
    activity: [activity("created", `Copied from ${q.number}`)],
    messages: [],
    brand: undefined,
    revision: 1,
    acceptance: undefined,
    declineReason: undefined,
    archived: false,
    createdAt: now(),
    updatedAt: now(),
  };
  return create(copy);
}

/** Records that a quotation was sent. Pass `validUntil` to renew one that has expired. */
export function markSent(q: Quote, how: string, validUntil?: string) {
  const { data, put } = useApp.getState();
  const latest = data.quotes.find((x) => x.id === q.id) ?? q;
  const first = latest.status === "draft" || !!validUntil;
  return put("quotes", {
    ...latest,
    status: first ? "sent" : latest.status,
    ...(validUntil && { validUntil, revision: latest.revision + 1 }),
    brand: latest.brand ?? data.brand,
    activity: [activity(first ? "sent" : "reminder", how), ...latest.activity],
    updatedAt: now(),
  });
}

export function saveAsTemplate(q: Quote, name: string) {
  const { data, put } = useApp.getState();
  const t: Template = {
    ...copyContent(q),
    id: uid("tpl"),
    name,
    industry: "My templates",
    description: `Saved from ${q.number}`,
    sampleBrand: data.brand,
    sampleClient: { name: "Client name", company: "Company", email: "", phone: "", address: "Client address" },
    tier: "free",
    featured: false,
    published: true,
    uses: 0,
    own: true,
    updatedAt: now(),
  };
  return put("templates", t);
}

export const shareUrl = (id: string) => `${window.location.origin}/q/${id}`;
