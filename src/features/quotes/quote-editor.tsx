"use client";

import { Eye, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { DataGate } from "@/components/shell/data-gate";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/misc";
import { PricingFields } from "@/features/editor/content-panel";
import { Editor } from "@/features/editor/editor";
import type { Update } from "@/features/editor/use-editor";
import { now } from "@/lib/dates";
import { currencies, statusOf } from "@/lib/money";
import { activity, duplicateQuote } from "@/lib/quotes";
import type { CurrencyCode, Party, Quote } from "@/lib/types";
import { useApp, useData } from "@/stores/app-store";
import { SendDialog } from "./send-dialog";

export function QuoteEditorPage({ id }: { id: string }) {
  return (
    <DataGate scope="app" fallback={<div role="status" aria-label="Loading" className="h-dvh animate-pulse bg-brand-50" />}>
      <QuoteEditor key={id} id={id} />
    </DataGate>
  );
}

function QuoteEditor({ id }: { id: string }) {
  const router = useRouter();
  const quote = useData("quotes").find((q) => q.id === id);
  const brand = useData("brand");
  const catalogue = useData("catalogue");
  const [sending, setSending] = useState(false);
  const [renewed, setRenewed] = useState(0);

  if (!quote) return <EmptyState title="This quotation no longer exists" body="It may have been deleted." action={<ButtonLink href="/quotes">All quotations</ButtonLink>} />;

  const status = statusOf(quote);
  if (status === "accepted" || status === "declined")
    return (
      <EmptyState
        title={`${quote.number} was ${status}`}
        body="It is locked so that it always matches what the client saw. Make a copy to change it."
        action={
          <div className="flex gap-2">
            <ButtonLink variant="secondary" href={`/quotes/${id}`}>View it</ButtonLink>
            <Button onClick={() => void duplicateQuote(quote).then((c) => c && router.push(`/quotes/${c.id}/edit`))}>Make a copy</Button>
          </div>
        }
      />
    );

  return (
    <>
      <Editor<Quote>
        key={renewed}
        initial={quote}
        brand={brand}
        sentBrand={quote.brand}
        catalogue={catalogue}
        canUseBrand
        backHref={`/quotes/${id}`}
        backLabel="Back to quotation"
        onSave={async (d) => {
          const { data, put } = useApp.getState();
          const latest = data.quotes?.find((q) => q.id === id);
          if (!latest) return true; // deleted elsewhere: nothing left to save
          // The client may have answered while this tab was open. Keep their response, change only what is edited here.
          if (latest.status === "accepted" || latest.status === "declined") {
            toast.error("The client has already responded, so this quotation is locked.");
            return false;
          }
          const edited = latest.status !== "draft" && latest.activity[0]?.kind !== "edited";
          return put("quotes", {
            ...latest,
            title: d.title, currency: d.currency, taxLabel: d.taxLabel, taxRate: d.taxRate, discount: d.discount,
            items: d.items, blocks: d.blocks, design: d.design,
            number: d.number, issueDate: d.issueDate, validUntil: d.validUntil,
            clientId: d.clientId, client: d.client, internalNote: d.internalNote,
            brand: d.brand ?? latest.brand, revision: latest.revision + 1,
            activity: edited ? [activity("edited", "Edited after sending"), ...latest.activity] : latest.activity,
            updatedAt: now(),
          });
        }}
        details={(d, update) => <DetailsPanel draft={d} update={update} />}
        actions={(flush) => (
          <>
            <Button variant="secondary" className="hidden sm:inline-flex" onClick={() => void flush().then((ok) => ok && window.open(`/q/${id}?preview=1`, "_blank"))}><Eye /> Client view</Button>
            <Button onClick={() => void flush().then((ok) => ok && setSending(true))}><Send /> Send</Button>
          </>
        )}
      />
      <SendDialog quote={quote} open={sending} onOpenChange={setSending} onRenewed={() => setRenewed((n) => n + 1)} />
    </>
  );
}

function DetailsPanel({ draft: d, update }: { draft: Quote; update: Update<Quote> }) {
  const clients = useData("clients");
  const platform = useData("platform");
  const client = (patch: Partial<Party>) => update({ client: { ...d.client, ...patch } }, `client:${Object.keys(patch)[0]}`);
  return (
    <div className="divide-y divide-line">
      <div className="space-y-4 p-5">
        <Field label="Client">
          <Select
            value={d.clientId}
            onChange={(e) => {
              const c = clients.find((x) => x.id === e.target.value);
              update({
                clientId: c?.id ?? "",
                client: c ? { name: c.name, company: c.company, email: c.email, phone: c.phone, address: c.address } : { name: "", company: "", email: "", phone: "", address: "" },
              });
            }}
          >
            <option value="">Not in my client list</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.company && `, ${c.company}`}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Contact name"><Input value={d.client.name} onChange={(e) => client({ name: e.target.value })} /></Field>
          <Field label="Company"><Input value={d.client.company} onChange={(e) => client({ company: e.target.value })} /></Field>
          <Field label="Email"><Input type="email" value={d.client.email} onChange={(e) => client({ email: e.target.value })} /></Field>
          <Field label="Phone"><Input type="tel" value={d.client.phone} onChange={(e) => client({ phone: e.target.value })} /></Field>
        </div>
        <Field label="Address" hint="Changes here apply to this quotation only."><Textarea rows={2} value={d.client.address} onChange={(e) => client({ address: e.target.value })} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3 p-5">
        <Field label="Number"><Input value={d.number} onChange={(e) => update({ number: e.target.value }, "number")} /></Field>
        <Field label="Currency">
          <Select value={d.currency} onChange={(e) => update({ currency: e.target.value as CurrencyCode })}>
            {[...new Set([d.currency, ...platform.currencies])].map((c) => <option key={c} value={c}>{currencies[c]}</option>)}
          </Select>
        </Field>
        <Field label="Date"><Input type="date" value={d.issueDate} onChange={(e) => e.target.value && update({ issueDate: e.target.value })} /></Field>
        <Field label="Valid until" error={d.validUntil < d.issueDate ? "This is before the quotation date." : undefined}>
          <Input type="date" min={d.issueDate} value={d.validUntil} onChange={(e) => e.target.value && update({ validUntil: e.target.value })} />
        </Field>
      </div>
      <div className="space-y-4 p-5"><PricingFields draft={d} update={update as Update} /></div>
      <div className="p-5">
        <Field label="Private note" hint="Only you and your team can see this."><Textarea rows={3} value={d.internalNote} onChange={(e) => update({ internalNote: e.target.value }, "note")} /></Field>
      </div>
    </div>
  );
}
