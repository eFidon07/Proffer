"use client";

import { useState } from "react";
import { Sheet } from "@/components/quote/sheet";
import { Select } from "@/components/ui/field";
import { sampleMeta } from "@/features/templates/sample";
import { fonts, swatches } from "@/lib/design";
import { seedTemplates } from "@/lib/content/templates";
import type { FontId } from "@/lib/types";
import { cn } from "@/lib/utils";

const shown = ["tpl_catering", "tpl_solar", "tpl_interior", "tpl_consult"].map((id) => seedTemplates().find((t) => t.id === id)!);

/** Lets visitors recolour every template at once: the product's main idea, tried in two clicks. */
export function RebrandDemo() {
  const [accent, setAccent] = useState("");
  const [font, setFont] = useState<FontId | "">("");
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div role="group" aria-label="Brand colour" className="flex flex-wrap items-center gap-2.5">
          <button type="button" aria-pressed={!accent} onClick={() => setAccent("")} className={cn("h-9 rounded-sm border border-line-strong/60 px-3 text-sm font-medium", !accent && "border-ink ring-1 ring-ink")}>Original</button>
          {swatches.map((c) => (
            <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={accent === c} onClick={() => setAccent(c)} style={{ background: c }} className={cn("size-9 rounded-sm ring-offset-2", accent === c && "ring-2 ring-ink")} />
          ))}
        </div>
        <Select aria-label="Heading typeface" value={font} onChange={(e) => setFont(e.target.value as FontId | "")} className="w-52">
          <option value="">Original typefaces</option>
          {(Object.keys(fonts) as FontId[]).map((f) => <option key={f} value={f}>{fonts[f].label}</option>)}
        </Select>
      </div>
      <ul className="mt-9 grid grid-cols-2 gap-x-5 gap-y-8 lg:grid-cols-4">
        {shown.map((t) => {
          const design = { ...t.design, ...(accent && { accent }), ...(font && { headingFont: font }) };
          return (
            <li key={t.id}>
              <div className="border border-line"><Sheet thumbnail content={{ ...t, design }} meta={sampleMeta(t)} brand={t.sampleBrand} /></div>
              <h3 className="mt-3 text-[15px] font-medium">{t.name}</h3>
            </li>
          );
        })}
      </ul>
    </>
  );
}
