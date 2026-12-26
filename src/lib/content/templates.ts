import type { Block, BlockType, Brand, Design, LineItem, Party, QuoteContent, Template } from "../types";

let n = 0;
const id = (p: string) => `${p}_${++n}`;

type ItemSeed = [name: string, description: string, qty: number, unit: string, price: number, optional?: boolean];

export function makeItems(rows: ItemSeed[]): LineItem[] {
  return rows.map(([name, description, qty, unit, price, optional = false]) => ({
    id: id("item"),
    name,
    description,
    qty,
    unit,
    price,
    optional,
    selected: !optional,
  }));
}

export function makeBlock(type: BlockType, title: string, extra: Partial<Block> = {}): Block {
  return { id: id("block"), type, title, hidden: false, ...extra };
}

const text = (title: string, body: string) => makeBlock("text", title, { body });
const timeline = (title: string, rows: [string, string][]) =>
  makeBlock("timeline", title, { rows: rows.map(([label, detail]) => ({ id: id("row"), label, detail })) });
const payment = (rows: [string, number][]) =>
  makeBlock("payment", "Payment schedule", {
    milestones: rows.map(([label, percent]) => ({ id: id("ms"), label, percent })),
  });
const items = (title = "What is included") => makeBlock("items", title);
const sum = () => makeBlock("totals", "Total");
const sign = () =>
  makeBlock("signature", "Acceptance", {
    body: "By signing, you accept this quotation and the terms set out above.",
  });

const design = (d: Partial<Design>): Design => ({
  layout: "letterhead",
  accent: "#0e5f56",
  headingFont: "baskerville",
  bodyFont: "dm-sans",
  table: "ruled",
  density: "regular",
  paper: "white",
  cover: false,
  showQuantity: true,
  showItemNotes: true,
  ...d,
});

const brand = (businessName: string, tagline: string, d: Design, city: string): Brand => ({
  businessName,
  tagline,
  logo: null,
  email: `hello@${businessName.toLowerCase().replace(/[^a-z]/g, "")}.example`,
  phone: "+234 800 000 0000",
  address: city,
  website: `${businessName.toLowerCase().replace(/[^a-z]/g, "")}.example`,
  taxId: "",
  accent: d.accent,
  headingFont: d.headingFont,
  bodyFont: d.bodyFont,
  bankDetails: "",
  defaultTerms: "",
  footerNote: "Thank you for considering us.",
});

const client = (name: string, company: string, address: string): Party => ({
  name,
  company,
  email: `${name.split(" ")[0].toLowerCase()}@${company.toLowerCase().replace(/[^a-z]/g, "")}.example`,
  phone: "+234 800 111 2222",
  address,
});

interface Seed extends Partial<QuoteContent> {
  id: string;
  name: string;
  industry: string;
  description: string;
  business: [name: string, tagline: string, address: string];
  to: Party;
  design: Design;
  items: LineItem[];
  blocks: Block[];
  title: string;
  tier?: "free" | "pro";
  featured?: boolean;
  published?: boolean;
  uses: number;
}

const build = (s: Seed): Template => ({
  id: s.id,
  name: s.name,
  industry: s.industry,
  description: s.description,
  title: s.title,
  currency: "NGN",
  taxLabel: "VAT",
  taxRate: s.taxRate ?? 7.5,
  discount: s.discount ?? { type: "percent", value: 0 },
  items: s.items,
  blocks: s.blocks,
  design: s.design,
  sampleBrand: brand(s.business[0], s.business[1], s.design, s.business[2]),
  sampleClient: s.to,
  tier: s.tier ?? "free",
  featured: s.featured ?? false,
  published: s.published ?? true,
  uses: s.uses,
  own: false,
  updatedAt: "2026-01-01T09:00:00.000Z",
});

/** Free of clock and random calls, so the landing page can use it while prerendering. */
export function seedTemplates(): Template[] {
  n = 0;
  return [
    build({
      id: "tpl_web",
      name: "Website design and build",
      industry: "Technology",
      description: "For studios and freelancers quoting a site from first workshop to launch.",
      title: "Company website redesign",
      business: ["Northlane Studio", "Websites and digital products", "Yaba, Lagos"],
      to: client("Ada Nwosu", "Palmgrove Clinics", "14 Adeola Odeku Street, Victoria Island, Lagos"),
      design: design({ layout: "band", accent: "#1f3a68", headingFont: "dm-sans" }),
      featured: true,
      uses: 1284,
      items: makeItems([
        ["Discovery workshop", "Half-day session, goals and page list", 1, "session", 180000],
        ["Interface design", "Up to eight page designs, two rounds of changes", 8, "page", 95000],
        ["Build and testing", "Responsive build, content editing, speed checks", 1, "project", 850000],
        ["Search setup", "Page titles, sitemap and analytics", 1, "project", 120000],
        ["Monthly care plan", "Updates, backups and two hours of changes", 12, "month", 45000, true],
      ]),
      blocks: [
        text("Summary", "A new website that lets patients find a clinic, see services and book an appointment from their phone. This quotation covers design, build and launch."),
        items(),
        sum(),
        timeline("Timeline", [["Weeks 1 to 2", "Workshop and page structure"], ["Weeks 3 to 5", "Design and feedback"], ["Weeks 6 to 9", "Build, content and testing"], ["Week 10", "Launch and handover"]]),
        payment([["On acceptance", 50], ["On design approval", 25], ["On launch", 25]]),
        text("Terms", "Prices hold until the date shown above. Work outside this scope is quoted separately. You own the finished site once the final payment clears."),
        sign(),
      ],
    }),
    build({
      id: "tpl_catering",
      name: "Event catering",
      industry: "Events and food",
      description: "Menus priced per guest, with service staff and optional extras.",
      title: "Wedding reception catering for 250 guests",
      business: ["Saffron Table", "Catering for celebrations", "Lekki, Lagos"],
      to: client("Kemi Adebayo", "Adebayo family", "Ikoyi, Lagos"),
      design: design({ layout: "statement", accent: "#a3341f", bodyFont: "work-sans", paper: "ivory", density: "roomy" }),
      featured: true,
      uses: 967,
      items: makeItems([
        ["Main buffet", "Jollof and fried rice, grilled chicken, beef, moin moin, salad", 250, "guest", 9500],
        ["Small chops", "Samosa, spring rolls, puff puff, peppered snails", 250, "guest", 3200],
        ["Service team", "Servers and two supervisors for eight hours", 18, "person", 25000],
        ["Chafing dishes and tableware", "Delivery, setup and collection", 1, "set", 320000],
        ["Live grill station", "Fish and suya grilled on site", 1, "station", 450000, true],
      ]),
      blocks: [
        text("Your event", "Reception catering at the venue from 2pm to 10pm. The menu can be changed up to 14 days before the event."),
        items("Menu and service"),
        sum(),
        payment([["To confirm the date", 60], ["Seven days before the event", 40]]),
        text("Good to know", "Final guest numbers are due ten days before the event. Tell us about allergies and dietary needs when you confirm the menu."),
        sign(),
      ],
    }),
    build({
      id: "tpl_solar",
      name: "Solar and inverter installation",
      industry: "Construction and energy",
      description: "Equipment list with ratings, installation, warranty and load notes.",
      title: "5kVA solar backup system",
      business: ["Brightwell Energy", "Solar, inverters and wiring", "Garki, Abuja"],
      to: client("Musa Bello", "Bello residence", "Gwarinpa, Abuja"),
      design: design({ layout: "ledger", accent: "#b4531a", headingFont: "archivo", bodyFont: "archivo", table: "boxed", density: "compact" }),
      featured: true,
      uses: 812,
      items: makeItems([
        ["Hybrid inverter, 5kVA 48V", "Pure sine wave, two-year warranty", 1, "unit", 780000],
        ["Lithium battery, 5kWh", "Wall mounted, five-year warranty", 2, "unit", 1450000],
        ["Solar panel, 550W", "Monocrystalline, with roof mounts", 8, "panel", 145000],
        ["Cabling and protection", "DC and AC breakers, surge protection, earthing", 1, "set", 260000],
        ["Installation and testing", "Two-day installation by a certified team", 1, "job", 350000],
        ["Remote monitoring", "Phone app and one year of data", 1, "year", 60000, true],
      ]),
      blocks: [
        text("Load covered", "Lighting, two fridges, televisions, fans, router and one 1hp inverter air conditioner. Pumps and heaters stay on grid supply."),
        items("Equipment and installation"),
        sum(),
        timeline("Installation", [["Day 1", "Mounting, panels and cable runs"], ["Day 2", "Inverter, batteries, testing and handover"]]),
        payment([["Before equipment is ordered", 80], ["After testing", 20]]),
        text("Warranty", "Manufacturer warranties apply to all equipment. Our workmanship is covered for 12 months from the handover date."),
        sign(),
      ],
    }),
    build({
      id: "tpl_interior",
      name: "Interior fit-out",
      industry: "Construction and energy",
      description: "Room-by-room pricing for designers and contractors.",
      title: "Three-bedroom apartment fit-out",
      business: ["Oriel Interiors", "Residential design", "Ikoyi, Lagos"],
      to: client("Tomi Balogun", "Private residence", "Banana Island, Lagos"),
      design: design({ layout: "split", accent: "#5b4a8a", headingFont: "lora", bodyFont: "work-sans", table: "plain", density: "roomy" }),
      tier: "pro",
      featured: true,
      uses: 541,
      items: makeItems([
        ["Living and dining", "Joinery, lighting, curtains and furniture", 1, "room", 6400000],
        ["Main bedroom", "Wardrobes, headboard wall and soft furnishing", 1, "room", 3850000],
        ["Two guest bedrooms", "Wardrobes, beds and lighting", 2, "room", 2100000],
        ["Kitchen", "Cabinet fronts, worktop and splashback", 1, "room", 4700000],
        ["Art and styling", "Sourcing and hanging", 1, "set", 900000, true],
      ]),
      blocks: [
        text("The brief", "A calm, durable home for a family of five, using locally made joinery where possible. All drawings and site visits are included."),
        items("Rooms"),
        sum(),
        timeline("Programme", [["Weeks 1 to 3", "Drawings and material samples"], ["Weeks 4 to 10", "Workshop production"], ["Weeks 11 to 14", "Installation and snagging"]]),
        payment([["On acceptance", 40], ["Production complete", 40], ["Handover", 20]]),
        text("Not included", "Structural changes, air-conditioning units and building permits."),
        sign(),
      ],
    }),
    build({
      id: "tpl_photo",
      name: "Photography session",
      industry: "Creative",
      description: "Short and visual, for portrait, product and event photographers.",
      title: "Product photography, spring collection",
      business: ["Halide and Co", "Product and portrait photography", "Surulere, Lagos"],
      to: client("Zainab Yusuf", "Ankara Edit", "Surulere, Lagos"),
      design: design({ layout: "statement", accent: "#2b2f33", headingFont: "source-serif", bodyFont: "work-sans", table: "plain" }),
      uses: 498,
      items: makeItems([
        ["Studio day", "Photographer, assistant and lighting", 2, "day", 220000],
        ["Edited images", "Colour corrected, web and print sizes", 60, "image", 6500],
        ["Model and make-up", "One model per day", 2, "day", 110000, true],
      ]),
      blocks: [
        text("The shoot", "Two studio days covering 30 pieces, with front and detail views of each."),
        items(),
        sum(),
        text("Usage", "Images are licensed for your website, social channels and printed lookbooks for two years."),
        sign(),
      ],
    }),
    build({
      id: "tpl_consult",
      name: "Consulting engagement",
      industry: "Professional services",
      description: "Phases, day rates and clear outcomes for advisers and accountants.",
      title: "Finance process review",
      business: ["Marlow Advisory", "Finance and operations advisers", "Victoria Island, Lagos"],
      to: client("Chidi Okafor", "Harbour Logistics", "Apapa, Lagos"),
      design: design({ layout: "letterhead", accent: "#0e5f56" }),
      featured: true,
      uses: 1103,
      items: makeItems([
        ["Review of current process", "Interviews and document review", 6, "day", 250000],
        ["Recommendations report", "Findings, priorities and costs", 4, "day", 250000],
        ["Implementation support", "Weekly working sessions", 8, "session", 140000],
        ["Staff training", "Two half-day sessions", 2, "session", 180000, true],
      ]),
      blocks: [
        text("Background", "You asked us to review how invoices, approvals and payments move through the business, and to recommend changes the team can adopt within one quarter."),
        items("Scope and fees"),
        sum(),
        timeline("Phases", [["Phase 1", "Review, three weeks"], ["Phase 2", "Recommendations, two weeks"], ["Phase 3", "Implementation, eight weeks"]]),
        text("Terms", "Fees are billed monthly for work completed. Travel outside Lagos is charged at cost with your approval."),
        sign(),
      ],
    }),
    build({
      id: "tpl_clean",
      name: "Cleaning contract",
      industry: "Facilities",
      description: "Recurring service with a visit schedule and supplies.",
      title: "Office cleaning, six-month contract",
      business: ["Clearwater Facilities", "Office and estate cleaning", "Ikeja, Lagos"],
      to: client("Ngozi Eze", "Summit House", "Ikeja GRA, Lagos"),
      design: design({ layout: "band", accent: "#2f6b2f", headingFont: "work-sans", bodyFont: "work-sans", table: "striped", density: "compact" }),
      uses: 376,
      items: makeItems([
        ["Daily office cleaning", "Three cleaners, Monday to Friday", 6, "month", 420000],
        ["Cleaning supplies", "Detergents, bin liners and paper", 6, "month", 85000],
        ["Deep clean", "Carpets, windows and upholstery", 2, "visit", 210000],
        ["Weekend cover", "Two cleaners on Saturdays", 6, "month", 120000, true],
      ]),
      blocks: [
        text("Service", "Cleaning of four floors, including kitchens and washrooms, completed before 7:30am each weekday."),
        items("Monthly service"),
        sum(),
        text("Terms", "Billed at the start of each month. Either side may end the contract with 30 days of written notice."),
        sign(),
      ],
    }),
    build({
      id: "tpl_supply",
      name: "Equipment supply",
      industry: "Trade and supply",
      description: "A plain, dense price list for goods with delivery and lead times.",
      title: "Laptops and accessories",
      business: ["Kestrel Supplies", "Office and IT equipment", "Computer Village, Ikeja"],
      to: client("Femi Ojo", "Bluegate Schools", "Magodo, Lagos"),
      design: design({ layout: "ledger", accent: "#1f3a68", headingFont: "work-sans", bodyFont: "work-sans", table: "boxed", density: "compact", showItemNotes: true }),
      uses: 689,
      items: makeItems([
        ["Laptop, 14 inch, 16GB", "512GB storage, one-year warranty", 25, "unit", 720000],
        ["Laptop bag", "Padded, water resistant", 25, "unit", 18000],
        ["Wireless mouse", "Battery included", 25, "unit", 9500],
        ["Delivery within Lagos", "", 1, "trip", 45000],
      ]),
      discount: { type: "percent", value: 5 },
      blocks: [
        items("Goods"),
        sum(),
        text("Delivery", "Seven to ten working days after payment. Prices depend on stock and the exchange rate on the day of payment."),
        payment([["With order", 70], ["On delivery", 30]]),
        sign(),
      ],
    }),
    build({
      id: "tpl_brand",
      name: "Brand identity",
      industry: "Creative",
      description: "For designers presenting packages with room for optional work.",
      title: "Brand identity for a coffee roastery",
      business: ["Studio Ferra", "Identity and packaging", "Ibadan"],
      to: client("Bola Akin", "Roast District", "Bodija, Ibadan"),
      design: design({ layout: "split", accent: "#7a2e3a", bodyFont: "source-serif", table: "ruled" }),
      tier: "pro",
      uses: 455,
      items: makeItems([
        ["Brand strategy", "Positioning, name check and tone of voice", 1, "phase", 350000],
        ["Logo and identity", "Three directions, one developed in full", 1, "phase", 900000],
        ["Brand guidelines", "Printed and digital rules", 1, "document", 280000],
        ["Packaging design", "Two bag sizes and labels", 2, "design", 190000, true],
      ]),
      blocks: [
        text("Approach", "We start with the people who will drink the coffee, then design an identity that works from a one-inch label to a shopfront."),
        items("Phases"),
        sum(),
        payment([["On acceptance", 50], ["On final files", 50]]),
        text("Ownership", "All final artwork and usage rights transfer to you when the last payment clears."),
        sign(),
      ],
    }),
    build({
      id: "tpl_blank",
      name: "Blank quotation",
      industry: "General",
      description: "Items, a total and a signature. Add only what you need.",
      title: "Untitled quotation",
      business: ["Your business", "", "Your address"],
      to: client("Client name", "Company", "Client address"),
      design: design({}),
      uses: 2210,
      items: makeItems([["First item", "Describe what the client will receive", 1, "unit", 100000]]),
      blocks: [items(), sum(), text("Terms", "Add your terms here."), sign()],
    }),
    build({
      id: "tpl_tailor",
      name: "Bespoke tailoring",
      industry: "Creative",
      description: "Fabric, fittings and delivery dates for fashion houses.",
      title: "Groomsmen outfits",
      business: ["Thread and Thimble", "Bespoke tailoring", "Aba"],
      to: client("Emeka Obi", "Obi wedding", "Enugu"),
      design: design({ layout: "letterhead", accent: "#7a2e3a", headingFont: "lora", bodyFont: "lora", paper: "ivory" }),
      published: false,
      uses: 0,
      items: makeItems([
        ["Three-piece suit", "Wool blend, two fittings", 6, "suit", 185000],
        ["Matching cap", "Hand embroidered", 6, "piece", 22000, true],
      ]),
      blocks: [items(), sum(), timeline("Fittings", [["Week 1", "Measurements"], ["Week 4", "First fitting"], ["Week 6", "Collection"]]), sign()],
    }),
  ];
}
