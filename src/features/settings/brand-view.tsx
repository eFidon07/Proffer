"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ColorField, FontField } from "@/components/quote/design-controls";
import { Sheet } from "@/components/quote/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { ImagePicker, OwnerOnlyNote, PageHeader } from "@/components/ui/misc";
import { useConfirm } from "@/components/ui/overlay";
import { sampleMeta } from "@/features/templates/sample";
import { withBrand } from "@/lib/design";
import { now } from "@/lib/dates";
import type { Brand } from "@/lib/types";
import { plural } from "@/lib/utils";
import { useApp, useCan, useData } from "@/stores/app-store";
import { SaveBar } from "./save-bar";

export function BrandView() {
  const saved = useData("brand");
  const templates = useData("templates");
  const quotes = useData("quotes");
  const { put, setRecord } = useApp.getState();
  const { ask, dialog } = useConfirm();
  const can = useCan();
  // Only edited fields are held here, so changes saved elsewhere are never overwritten.
  const [edits, setEdits] = useState<Partial<Brand>>({});
  const b = { ...saved, ...edits };
  const set = (p: Partial<Brand>) => setEdits((x) => ({ ...x, ...p }));
  const sample = templates.find((t) => t.id === "tpl_consult") ?? templates[0];
  const drafts = quotes.filter((q) => q.status === "draft");
  const text = (k: keyof Brand) => ({ value: (b[k] as string) ?? "", onChange: (e: { target: { value: string } }) => set({ [k]: e.target.value }) });

  async function save() {
    if (!(await setRecord("brand", b))) return;
    setEdits({});
    toast.success("Brand kit saved");
    const visual = b.accent !== saved.accent || b.headingFont !== saved.headingFont || b.bodyFont !== saved.bodyFont;
    if (visual && drafts.length)
      ask({
        title: "Update your drafts too?",
        body: `${plural(drafts.length, "draft")} can switch to the new colour and typefaces. Quotations you have already sent stay as they are.`,
        action: "Update drafts",
        run: () => {
          void Promise.all(drafts.map((q) => put("quotes", { ...q, design: withBrand(q.design, b), revision: q.revision + 1, updatedAt: now() }))).then(
            (done) => done.every(Boolean) && toast.success("Drafts updated"),
          );
        },
      });
  }

  return (
    <>
      <PageHeader title="Brand kit" description="Set this once. Every template, draft and new quotation picks it up. Sent quotations keep the details they were sent with." />
      <div className="grid gap-12 lg:grid-cols-[1fr_23rem]">
        <div className="min-w-0">
          {!can.manage && <OwnerOnlyNote />}
          <fieldset disabled={!can.manage} className="min-w-0 space-y-10">
          <legend className="sr-only">Brand kit</legend>
          <Group title="Logo">
            <div className="flex flex-wrap items-center gap-4">
              <div className="grid h-24 w-44 place-items-center border border-dashed border-line-strong p-3">
                {b.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- user upload held as a data URL
                  <img src={b.logo} alt="Your logo" className="max-h-full max-w-full object-contain" />
                ) : <span className="text-center text-[13px] text-muted">Your initials are used until you add a logo</span>}
              </div>
              <div className="flex gap-2">
                <ImagePicker label="Upload logo" maxSize={600} onImage={(logo) => set({ logo })}>{b.logo ? "Replace logo" : "Upload logo"}</ImagePicker>
                {b.logo && <Button variant="ghost" size="sm" onClick={() => set({ logo: null })}><Trash2 /> Remove</Button>}
              </div>
            </div>
          </Group>
          <Group title="Look">
            <ColorField label="Brand colour" value={b.accent} onChange={(accent) => set({ accent })} />
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <FontField label="Heading typeface" value={b.headingFont} onChange={(headingFont) => set({ headingFont })} />
              <FontField label="Body typeface" value={b.bodyFont} onChange={(bodyFont) => set({ bodyFont })} />
            </div>
          </Group>
          <Group title="Business details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Business name"><Input required {...text("businessName")} /></Field>
              <Field label="Tagline"><Input {...text("tagline")} /></Field>
              <Field label="Email"><Input type="email" {...text("email")} /></Field>
              <Field label="Phone"><Input type="tel" {...text("phone")} /></Field>
              <Field label="Website"><Input {...text("website")} /></Field>
              <Field label="Tax or registration number"><Input {...text("taxId")} /></Field>
              <Field label="Address" className="sm:col-span-2"><Textarea rows={2} {...text("address")} /></Field>
            </div>
          </Group>
          <Group title="Standard wording">
            <div className="space-y-4">
              <Field label="Bank details" hint="Shown under the payment schedule"><Textarea rows={3} {...text("bankDetails")} /></Field>
              <Field label="Default terms" hint="Fills the Terms section of each new quotation"><Textarea rows={3} {...text("defaultTerms")} /></Field>
              <Field label="Footer note"><Input {...text("footerNote")} /></Field>
            </div>
          </Group>
          <SaveBar dirty={JSON.stringify(b) !== JSON.stringify(saved)} onReset={() => setEdits({})} onSave={() => void save()} />
          </fieldset>
        </div>
        <aside aria-label="Preview" className="self-start lg:sticky lg:top-24">
          <div className="bg-brand-50 p-5"><Sheet content={{ ...sample, design: withBrand(sample.design, b) }} meta={sampleMeta(sample)} brand={b} /></div>
        </aside>
      </div>
      {dialog}
    </>
  );
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section><h2 className="mb-4 border-b border-line pb-2 font-serif text-[17px]">{title}</h2>{children}</section>
);
