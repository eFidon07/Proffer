"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, NumberInput, SearchInput, Select, Textarea } from "@/components/ui/field";
import { EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { Modal, useConfirm } from "@/components/ui/overlay";
import { currencies, formatMoney } from "@/lib/money";
import type { CatalogueItem, CurrencyCode } from "@/lib/types";
import { uid } from "@/lib/utils";
import { useApp, useCan, useData } from "@/stores/app-store";

const blank = (currency: CurrencyCode): CatalogueItem => ({ id: uid("ca"), name: "", description: "", category: "", unit: "unit", price: 0, currency });

export function CatalogueView() {
  const items = useData("catalogue");
  const { currency } = useData("settings");
  const offered = useData("platform").currencies;
  const can = useCan();
  const { put, remove } = useApp.getState();
  const { ask, dialog } = useConfirm();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => blank(currency));
  const q = query.trim().toLowerCase();
  const rows = items.filter((i) => !q || `${i.name} ${i.category}`.toLowerCase().includes(q)).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  const existing = items.some((i) => i.id === form.id);
  const edit = (i: CatalogueItem) => { setForm(i); setOpen(true); };
  const set = (p: Partial<CatalogueItem>) => setForm((f) => ({ ...f, ...p }));

  return (
    <>
      <PageHeader title="Catalogue" description="Products and services you quote often. Add them to any quotation in two clicks." actions={can.edit && <Button onClick={() => edit(blank(currency))}><Plus /> Add item</Button>} />
      <SearchInput label="Search catalogue" value={query} onChange={(e) => setQuery(e.target.value)} className="mb-4 max-w-sm" />
      {rows.length ? (
        <Table>
          <thead><tr><Th>Item</Th><Th className="hidden sm:table-cell">Category</Th><Th className="text-right">Price</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
          <tbody>
            {rows.map((i) => (
              <tr key={i.id} className="hover:bg-panel">
                <Td><span className="font-medium">{i.name}</span><div className="text-[13px] text-muted">{i.description}</div></Td>
                <Td className="hidden sm:table-cell">{i.category}</Td>
                <Td className="tabular text-right whitespace-nowrap"><span className="font-medium">{formatMoney(i.price, i.currency)}</span><div className="text-[13px] text-muted">per {i.unit}</div></Td>
                <Td className="w-20 text-right whitespace-nowrap">
                  {can.edit && <><Button variant="ghost" size="icon" aria-label={`Edit ${i.name}`} onClick={() => edit(i)}><Pencil /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Delete ${i.name}`} onClick={() => ask({ title: `Delete ${i.name}?`, body: "Quotations that already include it are not affected.", action: "Delete item", danger: true, run: () => void remove("catalogue", i.id).then((ok) => ok && toast.success("Item deleted")) })}><Trash2 /></Button></>}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState title={q ? "No item matches that" : "Nothing saved yet"} body={q ? "Try another word." : can.edit ? "Add the things you sell so you never retype a price." : "Items your team adds appear here."} action={!q && can.edit && <Button onClick={() => edit(blank(currency))}>Add item</Button>} />
      )}
      <Modal open={open} onOpenChange={setOpen} title={existing ? "Edit item" : "Add item"}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void put("catalogue", form).then((ok) => ok && toast.success(existing ? "Item updated" : "Item added"));
            setOpen(false);
          }}
        >
          <Field label="Name" className="sm:col-span-2"><Input required value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={form.description} onChange={(e) => set({ description: e.target.value })} /></Field>
          <Field label="Price"><NumberInput value={form.price} onValue={(price) => set({ price })} /></Field>
          <Field label="Currency"><Select value={form.currency} onChange={(e) => set({ currency: e.target.value as CurrencyCode })}>{[...new Set([form.currency, ...offered])].map((c) => <option key={c} value={c}>{currencies[c]}</option>)}</Select></Field>
          <Field label="Unit" hint="For example hour, day or box"><Input required value={form.unit} onChange={(e) => set({ unit: e.target.value })} /></Field>
          <Field label="Category"><Input list="categories" value={form.category} onChange={(e) => set({ category: e.target.value })} /></Field>
          <datalist id="categories">{[...new Set(items.map((i) => i.category))].map((c) => <option key={c} value={c} />)}</datalist>
          <div className="flex justify-end sm:col-span-2"><Button type="submit">{existing ? "Save changes" : "Add item"}</Button></div>
        </form>
      </Modal>
      {dialog}
    </>
  );
}
