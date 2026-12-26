import type { Activity, Client, Database, Quote, QuoteStatus, Template } from "../types";
import { dayFromNow, formatDate, stampFromNow } from "../dates";
import { plans } from "../content/plans";
import { seedTemplates } from "../content/templates";
import { withBrand } from "../design";

/**
 * Demo content for running the UI without a backend. All people and businesses are made up.
 * Dates are relative to today so the demo never looks stale.
 */

const clients: Client[] = (
  [
    ["cl_1", "Adaeze Nwosu", "Palmgrove Clinics", "adaeze@palmgrove.example", "+234 801 000 0001", "14 Adeola Odeku Street, Victoria Island, Lagos", "Prefers WhatsApp. Finance signs off on Thursdays.", -210],
    ["cl_2", "Chidi Okafor", "Harbour Logistics", "chidi@harbour.example", "+234 801 000 0002", "7 Creek Road, Apapa, Lagos", "", -160],
    ["cl_3", "Zainab Yusuf", "Ankara Edit", "zainab@ankaraedit.example", "+234 801 000 0003", "22 Bode Thomas Street, Surulere, Lagos", "Repeat client.", -122],
    ["cl_4", "Femi Ojo", "Bluegate Schools", "femi@bluegate.example", "+234 801 000 0004", "3 CMD Road, Magodo, Lagos", "", -90],
    ["cl_5", "Grace Mensah", "Volta Foods", "grace@volta.example", "+233 20 000 0005", "Airport Residential, Accra", "Quote in cedis when asked.", -64],
    ["cl_6", "Tunde Bakare", "Meridian Hotels", "tunde@meridian.example", "+234 801 000 0006", "Wuse 2, Abuja", "", -31],
    ["cl_7", "Ruth Danjuma", "Greenfield Farms", "ruth@greenfield.example", "+234 801 000 0007", "Barnawa, Kaduna", "", -12],
  ] as const
).map(([id, name, company, email, phone, address, note, d]) => ({
  id, name, company, email, phone, address, note, createdAt: stampFromNow(d),
}));

const brand: Database["brand"] = {
  businessName: "Lumen Works",
  tagline: "Design and software studio",
  logo: null,
  email: "hello@lumenworks.example",
  phone: "+234 800 555 0142",
  address: "18 Herbert Macaulay Way, Yaba, Lagos",
  website: "lumenworks.example",
  taxId: "TIN 00000000-0001",
  accent: "#0e5f56",
  headingFont: "baskerville",
  bodyFont: "dm-sans",
  bankDetails: "Example Bank\nLumen Works Ltd\nAccount 0000000000",
  defaultTerms: "Prices hold until the validity date. Work outside this scope is quoted separately.",
  footerNote: "Thank you for considering Lumen Works.",
};

function quote(
  t: Template,
  i: number,
  c: Client,
  title: string,
  status: QuoteStatus,
  sentDaysAgo: number,
  scale: number,
  extra: Partial<Quote> = {},
): Quote {
  const activity: Activity[] = [
    { id: `a${i}0`, kind: "created", text: `Created from “${t.name}”`, at: stampFromNow(-sentDaysAgo - 2) },
  ];
  if (status !== "draft") activity.unshift({ id: `a${i}1`, kind: "sent", text: `Sent to ${c.email}`, at: stampFromNow(-sentDaysAgo) });
  if (status === "viewed" || status === "accepted" || status === "declined")
    activity.unshift({ id: `a${i}2`, kind: "viewed", text: `${c.name} opened the quotation`, at: stampFromNow(-sentDaysAgo, 5) });
  if (status === "accepted")
    activity.unshift({ id: `a${i}3`, kind: "accepted", text: `${c.name} accepted and signed`, at: stampFromNow(-sentDaysAgo + 2) });
  if (status === "declined")
    activity.unshift({ id: `a${i}4`, kind: "declined", text: `${c.name} declined`, at: stampFromNow(-sentDaysAgo + 3) });

  return {
    ...structuredClone({ title: t.title, currency: t.currency, taxLabel: t.taxLabel, taxRate: t.taxRate, discount: t.discount, blocks: t.blocks }),
    items: structuredClone(t.items).map((it) => ({ ...it, price: Math.round((it.price * scale) / 500) * 500 })),
    design: withBrand(t.design, brand),
    id: `q_${i}`,
    number: `LW-${String(1000 + i)}`,
    title,
    clientId: c.id,
    client: { name: c.name, company: c.company, email: c.email, phone: c.phone, address: c.address },
    status,
    issueDate: dayFromNow(-sentDaysAgo),
    validUntil: dayFromNow(-sentDaysAgo + 21),
    templateId: t.id,
    views: status === "draft" || status === "sent" ? 0 : 2 + (i % 5),
    activity,
    messages: [],
    brand: status === "draft" ? undefined : brand,
    revision: 1,
    internalNote: "",
    archived: false,
    createdAt: stampFromNow(-sentDaysAgo - 2),
    updatedAt: activity[0].at,
    ...extra,
  };
}

const names: [string, string, string][] = [
  ["Ifeoma Chukwu", "Bright Path Tutors", "Nigeria"],
  ["Kwame Boateng", "Boateng Joinery", "Ghana"],
  ["Halima Sani", "Sani Fabrics", "Nigeria"],
  ["Peter Njoroge", "Njoroge Solar", "Kenya"],
  ["Lerato Dlamini", "Dlamini Events", "South Africa"],
  ["Oliver Hughes", "Hughes Landscapes", "United Kingdom"],
  ["Blessing Etim", "Etim Kitchens", "Nigeria"],
  ["Samuel Adjei", "Adjei Print", "Ghana"],
  ["Maryam Lawal", "Lawal Architects", "Nigeria"],
  ["Uche Eze", "Eze Security", "Nigeria"],
  ["Wanjiru Kamau", "Kamau Studio", "Kenya"],
  ["Yemi Alade-Cole", "Cole Photography", "Nigeria"],
];

export function seedDatabase(): Database {
  const templates = seedTemplates().map((t) => ({ ...t, updatedAt: stampFromNow(-Math.round(t.uses / 60) - 3) }));
  const t = (id: string) => templates.find((x) => x.id === id)!;
  const c = clients;

  const quotes: Quote[] = [
    quote(t("tpl_web"), 48, c[6], "Farm produce ordering site", "draft", 0, 0.9),
    quote(t("tpl_consult"), 47, c[5], "Booking process review", "viewed", 3, 1.1, {
      messages: [
        { id: "m1", from: "client", author: "Tunde Bakare", text: "Could the training sessions happen in Abuja rather than online?", at: stampFromNow(-1, -3) },
      ],
      views: 6,
    }),
    quote(t("tpl_brand"), 46, c[4], "Packaging refresh for cocoa range", "sent", 2, 1),
    quote(t("tpl_web"), 45, c[0], "Patient booking website", "accepted", 9, 1, {
      acceptance: { name: "Adaeze Nwosu", at: stampFromNow(-7), mode: "typed" },
    }),
    quote(t("tpl_supply"), 44, c[3], "Computer lab equipment", "viewed", 18, 0.6),
    quote(t("tpl_photo"), 43, c[2], "Lookbook photography", "accepted", 24, 1.2, {
      acceptance: { name: "Zainab Yusuf", at: stampFromNow(-22), mode: "typed" },
    }),
    quote(t("tpl_consult"), 42, c[1], "Fleet cost review", "declined", 30, 1.3, {
      declineReason: "We are holding this budget until next quarter.",
    }),
    quote(t("tpl_brand"), 41, c[2], "Seasonal campaign identity", "sent", 34, 0.8),
    quote(t("tpl_web"), 40, c[3], "Admissions portal", "accepted", 52, 1.5, {
      acceptance: { name: "Femi Ojo", at: stampFromNow(-50), mode: "typed" },
    }),
    quote(t("tpl_consult"), 39, c[0], "Clinic operations audit", "accepted", 81, 0.7, {
      acceptance: { name: "Adaeze Nwosu", at: stampFromNow(-79), mode: "typed" },
    }),
    quote(t("tpl_photo"), 38, c[5], "Hotel room photography", "accepted", 110, 2, {
      acceptance: { name: "Tunde Bakare", at: stampFromNow(-108), mode: "typed" },
    }),
    quote(t("tpl_web"), 37, c[1], "Shipment tracking page", "declined", 128, 0.8, {
      declineReason: "We chose a supplier with an existing tracking product.",
    }),
  ];

  return {
    quotes,
    clients,
    templates,
    brand,
    catalogue: [
      { id: "ca_1", name: "Discovery workshop", description: "Half-day session with your team", category: "Strategy", unit: "session", price: 180000 },
      { id: "ca_2", name: "Interface design", description: "Per page, two rounds of changes", category: "Design", unit: "page", price: 95000 },
      { id: "ca_3", name: "Front-end development", description: "Responsive build and testing", category: "Development", unit: "day", price: 120000 },
      { id: "ca_4", name: "API integration", description: "Connect a third-party service", category: "Development", unit: "integration", price: 260000 },
      { id: "ca_5", name: "Copywriting", description: "Per page, up to 600 words", category: "Content", unit: "page", price: 35000 },
      { id: "ca_6", name: "Care plan", description: "Updates, backups and two hours of changes", category: "Support", unit: "month", price: 45000 },
    ].map((i) => ({ ...i, currency: "NGN" as const })),
    billing: { trial: false, price: 9500, paidUntil: stampFromNow(18), nextPlan: null, card: "Visa ending 4081", method: "Visa ending 4081", pastDue: false },
    me: { name: "Demo User", admin: true, access: "Owner" },
    settings: {
      fullName: "Demo User",
      email: "demo@lumenworks.example",
      role: "Founder",
      currency: "NGN",
      taxLabel: "VAT",
      taxRate: 7.5,
      validityDays: 21,
      numberPrefix: "LW-",
      nextNumber: 1049,
      plan: "pro",
      notify: { viewed: true, accepted: true, message: true, expiring: true, product: false },
      reminders: { enabled: true, afterDays: 4, beforeExpiryDays: 2 },
    },
    team: [
      { id: "tm_1", name: "Demo User", email: "demo@lumenworks.example", role: "Owner", status: "active" },
      { id: "tm_2", name: "Sade Martins", email: "sade@lumenworks.example", role: "Editor", status: "active" },
      { id: "tm_3", name: "", email: "accounts@lumenworks.example", role: "Viewer", status: "invited" },
    ],
    notices: [
      { id: "no_1", text: "Tunde Bakare asked a question on LW-1047", href: "/quotes/q_47", at: stampFromNow(-1, -3), read: false },
      { id: "no_2", text: "Femi Ojo opened LW-1044, which expires in 3 days", href: "/quotes/q_44", at: stampFromNow(-2), read: false },
      { id: "no_3", text: "Adaeze Nwosu accepted LW-1045", href: "/quotes/q_45", at: stampFromNow(-7), read: true },
    ],
    tickets: [
      {
        id: "TK-311", subject: "PDF leaves a blank second page", userName: "Kwame Boateng", userEmail: "kwame@boatengjoinery.example",
        category: "Bug", priority: "urgent", status: "open", createdAt: stampFromNow(0, -4),
        messages: [{ id: "x1", from: "user", author: "Kwame Boateng", text: "When I print a one-page quotation from the Ledger layout, a blank page follows it. I need to send this today.", at: stampFromNow(0, -4) }],
      },
      {
        id: "TK-310", subject: "Pay yearly instead of monthly", userName: "Maryam Lawal", userEmail: "maryam@lawalarchitects.example",
        category: "Billing", priority: "normal", status: "open", createdAt: stampFromNow(-1),
        messages: [{ id: "x2", from: "user", author: "Maryam Lawal", text: "Can I move the Business plan to yearly billing before the next charge?", at: stampFromNow(-1) }],
      },
      {
        id: "TK-308", subject: "Adding a second signature", userName: "Demo User", userEmail: "demo@lumenworks.example",
        category: "Question", priority: "normal", status: "waiting", createdAt: stampFromNow(-3),
        messages: [
          { id: "x3", from: "user", author: "Demo User", text: "One of my clients needs two directors to sign. Is that possible?", at: stampFromNow(-3) },
          { id: "x4", from: "admin", author: "Support", text: "Not yet. For now, add a second Acceptance section and have them print and sign. Would that work for this client?", at: stampFromNow(-2) },
        ],
      },
      {
        id: "TK-301", subject: "Quotation in two currencies", userName: "Peter Njoroge", userEmail: "peter@njorogesolar.example",
        category: "Feature request", priority: "low", status: "resolved", createdAt: stampFromNow(-14),
        messages: [
          { id: "x5", from: "user", author: "Peter Njoroge", text: "I would like to show both shillings and dollars on one quotation.", at: stampFromNow(-14) },
          { id: "x6", from: "admin", author: "Support", text: "Thanks, Peter. We have added this to the list of requests.", at: stampFromNow(-13) },
        ],
      },
    ],
    users: names.map(([name, business, country], i) => ({
      id: `u_${i + 1}`,
      name,
      business,
      country,
      email: `${name.split(" ")[0].toLowerCase()}@${business.toLowerCase().replace(/[^a-z]/g, "")}.example`,
      plan: (["pro", "free", "free", "business", "pro", "free"] as const)[i % 6],
      status: i === 9 ? "suspended" : i === 11 ? "invited" : "active",
      quotes: i === 11 ? 0 : [84, 12, 7, 203, 46, 3, 19, 5, 131, 38, 9, 0][i],
      joinedAt: stampFromNow(-[340, 122, 8, 410, 96, 3, 60, 15, 280, 77, 29, 1][i]),
      lastSeenAt: stampFromNow(-[0, 1, 0, 0, 2, 3, 6, 1, 0, 21, 4, 1][i], -2),
      note: i === 9 ? "Suspended after two reports of quotations sent in another company’s name." : "",
    })),
    payments: names.slice(0, 10).map(([name], i) => ({
      id: `INV-${2210 - i}`,
      userName: name,
      plan: i % 3 === 0 ? "business" : "pro",
      amount: i % 3 === 0 ? 24000 : 9500,
      method: i % 2 ? "Bank transfer" : "Card",
      status: i === 3 ? "failed" : i === 7 ? "refunded" : "paid",
      at: stampFromNow(-i * 2, -3),
    })),
    reports: [
      { id: "rp_1", quoteNumber: "EZ-0093", business: "Eze Security", ownerEmail: "uche@ezesecurity.example", reason: "Impersonation", detail: "The logo and address belong to our company. We did not send this quotation.", reportedBy: "legal@rampartguards.example", status: "open", at: stampFromNow(-1) },
      { id: "rp_2", quoteNumber: "SF-0021", business: "Sani Fabrics", ownerEmail: "halima@sanifabrics.example", reason: "Unwanted messages", detail: "I receive reminders for a quotation I never asked for.", reportedBy: "info@corner.example", status: "open", at: stampFromNow(-2) },
      { id: "rp_3", quoteNumber: "HL-0110", business: "Hughes Landscapes", ownerEmail: "oliver@hugheslandscapes.example", reason: "Payment request looks wrong", detail: "The bank name did not match the business. They have since corrected it.", reportedBy: "tenant@home.example", status: "cleared", at: stampFromNow(-9) },
    ],
    audit: [
      { id: "au_1", actor: "Ope Adeyemi", action: "Suspended account", target: "Eze Security", area: "Users", at: stampFromNow(0, -5) },
      { id: "au_2", actor: "Ope Adeyemi", action: "Published template", target: "Brand identity", area: "Templates", at: stampFromNow(-1) },
      { id: "au_3", actor: "Lara Smith", action: "Refunded payment", target: "INV-2203", area: "Billing", at: stampFromNow(-2) },
      { id: "au_4", actor: "Lara Smith", action: "Cleared report", target: "HL-0110", area: "Moderation", at: stampFromNow(-8) },
      { id: "au_5", actor: "Ope Adeyemi", action: "Changed trial length", target: "7 to 14 days", area: "Settings", at: stampFromNow(-12) },
    ],
    announcements: [
      { id: "an_1", title: "Clients can now draw their signature", body: "The acceptance step accepts typed and drawn signatures.", audience: "everyone", tone: "info", live: true, createdAt: stampFromNow(-2) },
      { id: "an_2", title: "Planned maintenance on Sunday", body: "Quotations stay viewable, but editing pauses from 2am to 3am WAT.", audience: "everyone", tone: "warning", live: false, createdAt: stampFromNow(-20) },
    ],
    plans: structuredClone(plans),
    metrics: {
      totalUsers: 4218,
      newUsers: 386,
      quotesSent: 9640,
      revenue: 7_862_500,
      weekly: [61, 74, 69, 88, 82, 97, 91, 108].map((signups, i) => {
        const start = stampFromNow(-(7 - i) * 7);
        return { label: formatDate(start).replace(/ \d{4}$/, ""), signups, quotes: signups * 21 + i * 40 };
      }),
    },
    platform: {
      signupsOpen: true,
      maintenance: false,
      requireEmailVerification: true,
      drawnSignatures: true,
      whatsappSharing: true,
      clientMessages: true,
      trialDays: 14,
      currencies: ["NGN", "USD", "GBP", "EUR", "GHS", "KES", "ZAR"],
    },
  };
}
