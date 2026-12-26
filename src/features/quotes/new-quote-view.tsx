"use client";

import { Check, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Sheet } from "@/components/quote/sheet";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { PageHeader, ReadOnlyState, Switch } from "@/components/ui/misc";
import { ClientDialog } from "@/features/clients/client-dialog";
import { sampleMeta } from "@/features/templates/sample";
import { withBrand } from "@/lib/design";
import { currencies, hasPrices } from "@/lib/money";
import { createQuote, losesPrices } from "@/lib/quotes";
import { cn } from "@/lib/utils";
import { useCan, useData } from "@/stores/app-store";

export function NewQuoteView({ templateId = "", clientId = "" }: { templateId?: string; clientId?: string }) {
  const router = useRouter();
  const templates = useData("templates").filter((t) => t.published);
  const clients = useData("clients");
  const brand = useData("brand");
  const { plan, currency } = useData("settings");
  const can = useCan();
  const usable = templates.filter((t) => t.tier === "free" || plan !== "free");
  const [tpl, setTpl] = useState(templateId);
  const [client, setClient] = useState(clientId);
  const [title, setTitle] = useState("");
  const [useBrand, setUseBrand] = useState(true);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const chosen = usable.find((t) => t.id === tpl) ?? usable.find((t) => t.id === "tpl_blank") ?? usable[0];

  if (!can.edit) return <ReadOnlyState action={<ButtonLink href="/quotes">All quotations</ButtonLink>} />;

  return (
    <>
      <PageHeader title="New quotation" description="Pick a starting point. Every word, price and colour can be changed in the editor." />
      <div className="grid gap-10 lg:grid-cols-[19rem_1fr]">
        <form
          className="space-y-5 self-start lg:sticky lg:top-24"
          onSubmit={(e) => {
            e.preventDefault();
            setBusy(true);
            void createQuote(chosen, { client: clients.find((c) => c.id === client), title, useBrand }).then((q) => {
              setBusy(false);
              if (!q) return;
              setTitle("");
              router.push(`/quotes/${q.id}/edit`);
            });
          }}
        >
          <Field label="Client" hint={clients.length ? "You can leave this for later." : "Add your first client, or leave this for later."}>
            <Select value={client} onChange={(e) => setClient(e.target.value)}>
              <option value="">Choose later</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.company && `, ${c.company}`}</option>)}
            </Select>
          </Field>
          <Button variant="secondary" size="sm" onClick={() => setAdding(true)}><Plus /> Add a client</Button>
          <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={chosen.title} /></Field>
          <Switch label="Use my brand" hint="Your colour, typefaces and logo" checked={useBrand} onChange={setUseBrand} />
          <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Creating" : "Create quotation"}</Button>
          <p className="text-[13px] text-muted">Starting from “{chosen.name}”.</p>
          {losesPrices(chosen, currency) && hasPrices(chosen) && (
            <p role="note" className="rounded-md bg-canary-50 px-3.5 py-3 text-[13px]">
              You quote in {currencies[currency]}, and this template is priced in {currencies[chosen.currency]}. Its items are copied without prices, so you can add your own.
            </p>
          )}
        </form>

        <fieldset className="min-w-0">
          <legend className="sr-only">Starting point</legend>
          <div className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3">
            {[...usable].sort((a, b) => Number(b.own) - Number(a.own) || Number(b.id === "tpl_blank") - Number(a.id === "tpl_blank") || b.uses - a.uses).map((t) => {
              const on = t.id === chosen.id;
              const design = useBrand ? withBrand(t.design, brand) : t.design;
              return (
                <button key={t.id} type="button" aria-pressed={on} onClick={() => setTpl(t.id)} className="group text-left">
                  <span className={cn("relative block border border-line bg-white group-hover:border-brand-400", on && "border-brand-600 ring-2 ring-brand-600")}>
                    <Sheet thumbnail content={{ ...t, design }} meta={sampleMeta(t)} brand={useBrand ? brand : t.sampleBrand} />
                    {on && <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-brand-600 text-white"><Check className="size-4" aria-hidden /></span>}
                  </span>
                  <span className="mt-2 block text-sm font-medium">{t.name}</span>
                  <span className="block text-[13px] text-muted">{t.own ? "Saved by you" : t.industry}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>
      <ClientDialog open={adding} onOpenChange={setAdding} onSaved={(c) => setClient(c.id)} />
    </>
  );
}
