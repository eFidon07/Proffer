"use client";

import { Sheet } from "@/components/quote/sheet";
import { sampleMeta } from "@/features/templates/sample";
import { seedTemplates } from "@/lib/content/templates";
import { cn } from "@/lib/utils";

const template = seedTemplates().find((t) => t.id === "tpl_web")!;

/** One quotation on white, canary and rose copies, like a carbonless form. The brand's signature image. */
export function PaperStack({ className }: { className?: string }) {
  const design = { ...template.design, accent: "#0e5f56", headingFont: "baskerville" as const };
  const brand = { ...template.sampleBrand, headingFont: "baskerville" as const };
  return (
    <div aria-hidden className={cn("relative aspect-[1/1.24]", className)}>
      <div className="absolute top-[13%] right-0 aspect-[794/1123] w-[76%] rotate-7 bg-rose-200 shadow-sheet" />
      <div className="absolute top-[7%] right-[9%] aspect-[794/1123] w-[76%] rotate-3 bg-canary-300 shadow-sheet" />
      <div className="absolute top-0 left-0 w-[78%] -rotate-1 bg-white shadow-sheet"><Sheet thumbnail content={{ ...template, design }} meta={sampleMeta(template)} brand={brand} /></div>
    </div>
  );
}
