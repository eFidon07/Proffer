"use client";

import { Paintbrush } from "lucide-react";
import { useDeferredValue } from "react";
import { ColorField, FontField } from "@/components/quote/design-controls";
import { Sheet } from "@/components/quote/sheet";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/field";
import { Switch } from "@/components/ui/misc";
import { densities, layouts, papers, tableStyles, withBrand } from "@/lib/design";
import type { Brand, Density, Design, LayoutId, Paper, TableStyle } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { Draft, Update } from "./use-editor";

const options = <T extends string>(o: Record<T, string>) => (Object.keys(o) as T[]).map((value) => ({ value, label: o[value] }));

export function DesignPanel({ draft, update, brand, shownBrand, canUseBrand }: { draft: Draft; update: Update; brand: Brand; shownBrand: Brand; canUseBrand: boolean }) {
  const d = draft.design;
  const set = (patch: Partial<Design>, key = "") => update((x) => ({ design: { ...x.design, ...patch } }), key);
  // Thumbnails show the user's own content, so they redraw at low priority while typing.
  const preview = useDeferredValue(draft);
  const sameLook = d.accent === brand.accent && d.headingFont === brand.headingFont && d.bodyFont === brand.bodyFont;
  // A sent quotation keeps the business details it was sent with until they are updated here.
  const sameDetails = shownBrand === brand || JSON.stringify(shownBrand) === JSON.stringify(brand);
  const onBrand = sameLook && sameDetails;

  return (
    <div className="divide-y divide-line">
      <fieldset className="p-5">
        <legend className="float-left mb-3 text-sm font-semibold">Layout</legend>
        <div className="clear-both grid grid-cols-3 gap-x-3 gap-y-4">
          {(Object.keys(layouts) as LayoutId[]).map((id) => (
            <button key={id} type="button" aria-pressed={d.layout === id} onClick={() => set({ layout: id })} title={layouts[id].hint} className="group text-left">
              <span className={cn("block overflow-hidden border border-line group-hover:border-brand-400", d.layout === id && "border-brand-600 ring-2 ring-brand-600")}>
                <Sheet thumbnail content={{ ...preview, design: { ...preview.design, layout: id, cover: false } }} meta={preview} brand={shownBrand} />
              </span>
              <span className={cn("mt-1.5 block text-[13px]", d.layout === id ? "font-semibold" : "text-muted")}>{layouts[id].label}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="space-y-5 p-5">
        {canUseBrand && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-muted">{onBrand ? "Matches your brand kit" : sameDetails ? "Different from your brand kit" : "Sent with older business details"}</span>
            <Button variant="secondary" size="sm" disabled={onBrand} onClick={() => update({ design: withBrand(d, brand), ...(!sameDetails && { brand }) })}>
              <Paintbrush /> Apply my brand
            </Button>
          </div>
        )}
        <ColorField label="Colour" value={d.accent} onChange={(accent) => set({ accent }, "accent")} />
        <div className="grid grid-cols-2 gap-3">
          <FontField label="Heading typeface" value={d.headingFont} onChange={(headingFont) => set({ headingFont })} />
          <FontField label="Body typeface" value={d.bodyFont} onChange={(bodyFont) => set({ bodyFont })} />
        </div>
      </div>

      <div className="space-y-4 p-5">
        <Choice label="Items table"><Segmented label="Items table" value={d.table} onChange={(table: TableStyle) => set({ table })} options={options(tableStyles)} /></Choice>
        <Choice label="Spacing"><Segmented label="Spacing" value={d.density} onChange={(density: Density) => set({ density })} options={options(densities)} /></Choice>
        <Choice label="Paper">
          <Segmented
            label="Paper"
            value={d.paper}
            onChange={(paper: Paper) => set({ paper })}
            options={(Object.keys(papers) as Paper[]).map((p) => ({
              value: p,
              label: <><span aria-hidden className="size-3.5 border border-line-strong/60" style={{ background: papers[p].color }} />{papers[p].label}</>,
            }))}
          />
        </Choice>
      </div>

      <div className="space-y-3 p-5">
        <Switch label="Cover page" hint="A full page with the title and client name" checked={d.cover} onChange={(cover) => set({ cover })} />
        <Switch label="Quantity and price columns" hint="Turn off to show only the amount" checked={d.showQuantity} onChange={(showQuantity) => set({ showQuantity })} />
        <Switch label="Item descriptions" checked={d.showItemNotes} onChange={(showItemNotes) => set({ showItemNotes })} />
      </div>
    </div>
  );
}

const Choice = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <div aria-hidden className="mb-1.5 text-[13px] font-medium">{label}</div>
    {children}
  </div>
);
