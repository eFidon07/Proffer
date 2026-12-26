import type { Brand, Density, Design, FontId, LayoutId, Paper, TableStyle } from "./types";

/* Neither brand font includes the naira sign, so every stack ends with one that does. */
export const fonts: Record<FontId, { label: string; stack: string }> = {
  baskerville: { label: "Libre Baskerville", stack: '"Libre Baskerville Variable", "Source Serif 4 Variable", Georgia, serif' },
  "dm-sans": { label: "DM Sans", stack: '"DM Sans Variable", "Work Sans Variable", system-ui, sans-serif' },
  lora: { label: "Lora", stack: '"Lora Variable", "Source Serif 4 Variable", Georgia, serif' },
  "work-sans": { label: "Work Sans", stack: '"Work Sans Variable", system-ui, sans-serif' },
  archivo: { label: "Archivo", stack: '"Archivo Variable", system-ui, sans-serif' },
  "source-serif": { label: "Source Serif", stack: '"Source Serif 4 Variable", Georgia, serif' },
};

export const layouts: Record<LayoutId, { label: string; hint: string }> = {
  letterhead: { label: "Letterhead", hint: "Classic company letter" },
  band: { label: "Banner", hint: "Bold colour across the top" },
  split: { label: "Side column", hint: "Details beside the content" },
  ledger: { label: "Ledger", hint: "Boxed, like a printed form" },
  statement: { label: "Statement", hint: "Large title, total up front" },
};

export const tableStyles: Record<TableStyle, string> = {
  ruled: "Ruled",
  striped: "Striped",
  boxed: "Boxed",
  plain: "Plain",
};
export const densities: Record<Density, string> = { compact: "Compact", regular: "Regular", roomy: "Roomy" };
export const papers: Record<Paper, { label: string; color: string }> = {
  white: { label: "White", color: "#ffffff" },
  ivory: { label: "Ivory", color: "#fffdf4" },
  mist: { label: "Mist", color: "#f6f9fb" },
};

export const swatches = ["#0e5f56", "#1f3a68", "#7a2e3a", "#5b4a8a", "#b4531a", "#2f6b2f", "#a3341f", "#2b2f33"];

/** Puts a user's brand onto any design, keeping the layout choices. */
export function withBrand(design: Design, brand: Brand): Design {
  return { ...design, accent: brand.accent, headingFont: brand.headingFont, bodyFont: brand.bodyFont };
}
