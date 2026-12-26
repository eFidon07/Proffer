"use client";

import type { DocumentMeta } from "@/components/quote/document";
import { DataGate } from "@/components/shell/data-gate";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { EmptyState, Switch } from "@/components/ui/misc";
import { PricingFields } from "@/features/editor/content-panel";
import { Editor } from "@/features/editor/editor";
import type { Update } from "@/features/editor/use-editor";
import { sampleMeta } from "@/features/templates/sample";
import { now } from "@/lib/dates";
import { currencies } from "@/lib/money";
import type { CurrencyCode, Template } from "@/lib/types";
import { useApp, useData } from "@/stores/app-store";
import { audit } from "./audit";

type Draft = Template & DocumentMeta;

export function TemplateEditorPage({ id }: { id: string }) {
  return (
    <DataGate scope="admin" fallback={<div role="status" aria-label="Loading" className="h-dvh animate-pulse bg-brand-50" />}>
      <TemplateEditor key={id} id={id} />
    </DataGate>
  );
}

/** The same editor users have, pointed at a library template. */
function TemplateEditor({ id }: { id: string }) {
  const t = useData("templates").find((x) => x.id === id);
  const industries = [...new Set(useData("templates").filter((x) => !x.own).map((x) => x.industry))];
  if (!t) return <EmptyState title="This template no longer exists" body="It may have been deleted." action={<ButtonLink href="/admin/templates">All templates</ButtonLink>} />;

  const toggle = async () => {
    const latest = useApp.getState().data.templates.find((x) => x.id === id)!;
    if (await useApp.getState().put("templates", { ...latest, published: !latest.published })) audit("Templates", latest.published ? "Hid template" : "Published template", latest.name);
  };

  return (
    <Editor<Draft>
      initial={{ ...t, ...sampleMeta(t) }}
      brand={t.sampleBrand}
      backHref="/admin/templates"
      backLabel="Back to templates"
      onSave={async (d) => {
        const { data, put } = useApp.getState();
        const latest = data.templates?.find((x) => x.id === id);
        if (!latest) return true;
        return put("templates", {
          ...latest,
          title: d.title, currency: d.currency, taxLabel: d.taxLabel, taxRate: d.taxRate, discount: d.discount,
          items: d.items, blocks: d.blocks, design: d.design,
          name: d.name, industry: d.industry, description: d.description, tier: d.tier, featured: d.featured, sampleBrand: d.sampleBrand,
          updatedAt: now(),
        });
      }}
      actions={(flush) => <Button variant={t.published ? "secondary" : "primary"} onClick={() => void flush().then((ok) => (ok ? toggle() : undefined))}>{t.published ? "Hide from library" : "Publish"}</Button>}
      details={(d, update) => (
        <div className="divide-y divide-line">
          <div className="space-y-4 p-5">
            <Field label="Template name"><Input value={d.name} onChange={(e) => update({ name: e.target.value }, "name")} /></Field>
            <Field label="Description" hint="One sentence on who it is for"><Textarea rows={2} value={d.description} onChange={(e) => update({ description: e.target.value }, "description")} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Industry"><Input list="industries" value={d.industry} onChange={(e) => update({ industry: e.target.value }, "industry")} /></Field>
              <datalist id="industries">{industries.map((i) => <option key={i} value={i} />)}</datalist>
              <Field label="Available on"><Select value={d.tier} onChange={(e) => update({ tier: e.target.value as Template["tier"] })}><option value="free">Every plan</option><option value="pro">Pro and above</option></Select></Field>
            </div>
            <Switch label="Feature in library" checked={d.featured} onChange={(featured) => update({ featured })} />
          </div>
          <div className="space-y-4 p-5">
            <Field label="Sample business name" hint="Users see this only when they turn off “Show in my brand”."><Input value={d.sampleBrand.businessName} onChange={(e) => update({ sampleBrand: { ...d.sampleBrand, businessName: e.target.value } }, "sample")} /></Field>
            <Field label="Sample currency"><Select value={d.currency} onChange={(e) => update({ currency: e.target.value as CurrencyCode })}>{Object.entries(currencies).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <PricingFields draft={d} update={update as unknown as Update} />
          </div>
        </div>
      )}
    />
  );
}
