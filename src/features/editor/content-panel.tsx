"use client";

import {
  AlignLeft, ArrowDown, ArrowUp, Calculator, CalendarRange, ChevronDown, Copy, Eye, EyeOff, Image as ImageIcon,
  List, MoreHorizontal, PenLine, Plus, SeparatorHorizontal, Trash2, Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, NumberInput, Select, Textarea } from "@/components/ui/field";
import { ImagePicker } from "@/components/ui/misc";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/overlay";
import { formatMoney, lineTotal } from "@/lib/money";
import type { Block, BlockType, CatalogueItem, LineItem } from "@/lib/types";
import { cn, uid } from "@/lib/utils";
import { SortableList, SortableRow } from "./sortable";
import type { Draft, Update } from "./use-editor";

const kinds: Record<BlockType, { label: string; icon: typeof List; hint: string }> = {
  text: { label: "Text", icon: AlignLeft, hint: "Introduction, scope or terms" },
  items: { label: "Items", icon: List, hint: "Your products or services" },
  totals: { label: "Total", icon: Calculator, hint: "Discount, tax and total" },
  timeline: { label: "Timeline", icon: CalendarRange, hint: "Phases and dates" },
  payment: { label: "Payment schedule", icon: Wallet, hint: "Deposit and milestones" },
  image: { label: "Image", icon: ImageIcon, hint: "Photo, drawing or plan" },
  signature: { label: "Acceptance", icon: PenLine, hint: "Where the client signs" },
  pagebreak: { label: "Page break", icon: SeparatorHorizontal, hint: "Start a new page in print" },
};

/** These always show the same items and total, so a second one would only repeat the first. */
const onlyOnce: BlockType[] = ["items", "totals"];

function newBlock(type: BlockType): Block {
  const base: Block = { id: uid("block"), type, title: kinds[type].label, hidden: false };
  switch (type) {
    case "text": return { ...base, title: "New section", body: "" };
    case "timeline": return { ...base, rows: [{ id: uid("row"), label: "Week 1", detail: "" }] };
    case "payment":
      return { ...base, milestones: [{ id: uid("ms"), label: "On acceptance", percent: 50 }, { id: uid("ms"), label: "On completion", percent: 50 }] };
    case "image": return { ...base, title: "" };
    case "signature": return { ...base, body: "By signing, you accept this quotation and the terms set out above." };
    default: return base;
  }
}

export function ContentPanel({
  draft,
  update,
  selectedId,
  onSelect,
  catalogue,
}: {
  draft: Draft;
  update: Update;
  selectedId: string;
  onSelect: (id: string) => void;
  catalogue: CatalogueItem[];
}) {
  const setBlocks = (fn: (b: Block[]) => Block[], key?: string) => update((d) => ({ blocks: fn(d.blocks) }), key);
  const patchBlock = (id: string, patch: Partial<Block>, key = Object.keys(patch).join()) =>
    setBlocks((bs) => bs.map((b) => (b.id === id ? { ...b, ...patch } : b)), `${id}:${key}`);
  const shift = (i: number, by: number) =>
    setBlocks((bs) => {
      const next = [...bs];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });

  return (
    <div>
      <div className="border-b border-line p-5">
        <Field label="Quotation title">
          <Input value={draft.title} onChange={(e) => update({ title: e.target.value }, "title")} />
        </Field>
      </div>

      <SortableList items={draft.blocks} onReorder={(blocks) => update({ blocks })}>
        {(b, i) => {
          const kind = kinds[b.type];
          const open = selectedId === b.id;
          const name = b.title || kind.label;
          return (
            <SortableRow key={b.id} id={b.id} index={i} label={name} className="border-b border-line bg-white">
              {(handle) => (
                <div data-panel={b.id}>
                  <div className={cn("flex items-center gap-1 py-1.5 pr-3 pl-2", open && "bg-brand-50")}>
                    {handle}
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => onSelect(open ? "" : b.id)}
                      className={cn("flex h-9 min-w-0 flex-1 items-center gap-2.5 text-left text-sm font-medium", b.hidden && "text-muted")}
                    >
                      <kind.icon aria-hidden className="size-4 shrink-0 text-brand-600" />
                      <span className="truncate">{name}</span>
                      {b.hidden && <span className="text-[13px] font-normal">Hidden</span>}
                      <ChevronDown aria-hidden className={cn("ml-auto size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} />
                    </button>
                    <Menu trigger={<Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${name}`}><MoreHorizontal /></Button>}>
                      <MenuItem disabled={i === 0} onClick={() => shift(i, -1)}><ArrowUp /> Move up</MenuItem>
                      <MenuItem disabled={i === draft.blocks.length - 1} onClick={() => shift(i, 1)}><ArrowDown /> Move down</MenuItem>
                      <MenuItem onClick={() => patchBlock(b.id, { hidden: !b.hidden })}>{b.hidden ? <><Eye /> Show</> : <><EyeOff /> Hide</>}</MenuItem>
                      <MenuItem disabled={onlyOnce.includes(b.type)} onClick={() => setBlocks((bs) => bs.toSpliced(i + 1, 0, { ...structuredClone(b), id: uid("block") }))}><Copy /> Duplicate</MenuItem>
                      <MenuSeparator />
                      <MenuItem danger onClick={() => setBlocks((bs) => bs.filter((x) => x.id !== b.id))}><Trash2 /> Delete section</MenuItem>
                    </Menu>
                  </div>
                  {open && (
                    <div className="space-y-4 px-5 pt-3 pb-6">
                      <BlockForm block={b} patch={(p, key) => patchBlock(b.id, p, key)} draft={draft} update={update} catalogue={catalogue} />
                    </div>
                  )}
                </div>
              )}
            </SortableRow>
          );
        }}
      </SortableList>

      <div className="p-5">
        <Menu align="start" trigger={<Button variant="secondary" className="w-full"><Plus /> Add section</Button>}>
          {(Object.keys(kinds) as BlockType[]).map((type) => {
            const k = kinds[type];
            return (
              <MenuItem
                key={type}
                disabled={onlyOnce.includes(type) && draft.blocks.some((b) => b.type === type)}
                onClick={() => {
                  const b = newBlock(type);
                  setBlocks((bs) => [...bs, b]);
                  onSelect(b.id);
                }}
              >
                <k.icon />
                <span>{k.label}<span className="block text-[13px] text-muted">{k.hint}</span></span>
              </MenuItem>
            );
          })}
        </Menu>
      </div>
    </div>
  );
}

function BlockForm({
  block: b,
  patch,
  draft,
  update,
  catalogue,
}: {
  block: Block;
  patch: (p: Partial<Block>, key?: string) => void;
  draft: Draft;
  update: Update;
  catalogue: CatalogueItem[];
}) {
  const heading = (label = "Heading") => (
    <Field label={label}><Input value={b.title} onChange={(e) => patch({ title: e.target.value })} /></Field>
  );

  switch (b.type) {
    case "text":
    case "signature":
      return (
        <>
          {heading()}
          <Field label="Text"><Textarea rows={5} value={b.body} onChange={(e) => patch({ body: e.target.value })} /></Field>
        </>
      );
    case "items":
      return (
        <>
          {heading()}
          <ItemsForm draft={draft} update={update} catalogue={catalogue} />
        </>
      );
    case "totals":
      return (
        <>
          {heading("Label")}
          <PricingFields draft={draft} update={update} />
        </>
      );
    case "timeline": {
      const rows = b.rows ?? [];
      return (
        <>
          {heading()}
          {rows.map((r, i) => (
            <div key={r.id} className="grid grid-cols-[7.5rem_1fr_auto] gap-2">
              <Input aria-label={`Phase ${i + 1}`} value={r.label} onChange={(e) => patch({ rows: rows.map((x) => (x.id === r.id ? { ...x, label: e.target.value } : x)) }, r.id + "l")} />
              <Input aria-label={`Detail for phase ${i + 1}`} value={r.detail} onChange={(e) => patch({ rows: rows.map((x) => (x.id === r.id ? { ...x, detail: e.target.value } : x)) }, r.id + "d")} />
              <Button variant="ghost" size="icon" aria-label={`Remove phase ${i + 1}`} onClick={() => patch({ rows: rows.filter((x) => x.id !== r.id) }, uid())}><Trash2 /></Button>
            </div>
          ))}
          <Button variant="secondary" size="sm" onClick={() => patch({ rows: [...rows, { id: uid("row"), label: "Next phase", detail: "" }] }, uid())}><Plus /> Add phase</Button>
        </>
      );
    }
    case "payment": {
      const ms = b.milestones ?? [];
      const sum = ms.reduce((s, m) => s + m.percent, 0);
      return (
        <>
          {heading()}
          {ms.map((m, i) => (
            <div key={m.id} className="grid grid-cols-[1fr_5rem_auto] gap-2">
              <Input aria-label={`Milestone ${i + 1}`} value={m.label} onChange={(e) => patch({ milestones: ms.map((x) => (x.id === m.id ? { ...x, label: e.target.value } : x)) }, m.id + "l")} />
              <div className="relative">
                <NumberInput aria-label={`Percent for milestone ${i + 1}`} max={100} value={m.percent} onValue={(n) => patch({ milestones: ms.map((x) => (x.id === m.id ? { ...x, percent: n } : x)) }, m.id + "p")} className="pr-7" />
                <span aria-hidden className="absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">%</span>
              </div>
              <Button variant="ghost" size="icon" aria-label={`Remove milestone ${i + 1}`} onClick={() => patch({ milestones: ms.filter((x) => x.id !== m.id) }, uid())}><Trash2 /></Button>
            </div>
          ))}
          <div className="flex items-center justify-between gap-3">
            <Button variant="secondary" size="sm" onClick={() => patch({ milestones: [...ms, { id: uid("ms"), label: "Next payment", percent: Math.max(0, 100 - sum) }] }, uid())}><Plus /> Add payment</Button>
            <span className={cn("text-[13px]", sum === 100 ? "text-muted" : "font-medium text-danger")} role="status">
              {sum === 100 ? "Adds up to 100%" : `Adds up to ${sum}%. It should be 100%.`}
            </span>
          </div>
          <p className="text-[13px] text-muted">Your bank details come from Brand kit.</p>
        </>
      );
    }
    case "image":
      return (
        <>
          <ImagePicker label="Choose image" onImage={(src) => patch({ src }, uid())}>{b.src ? "Replace image" : "Choose image"}</ImagePicker>
          <Field label="Caption"><Input value={b.title} onChange={(e) => patch({ title: e.target.value })} /></Field>
        </>
      );
    case "pagebreak":
      return <p className="text-sm text-muted">Everything after this point starts on a new page when the quotation is printed or saved as a PDF.</p>;
  }
}

function ItemsForm({ draft, update, catalogue }: { draft: Draft; update: Update; catalogue: CatalogueItem[] }) {
  const setItem = (id: string, patch: Partial<LineItem>) =>
    update((d) => ({ items: d.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }), `${id}:${Object.keys(patch).join()}`);
  const add = (i: Partial<LineItem> = {}) =>
    update((d) => ({
      items: [...d.items, { id: uid("item"), name: "", description: "", qty: 1, unit: "unit", price: 0, optional: false, selected: true, ...i }],
    }));

  return (
    <>
      <div className="-mx-5 border-y border-line">
        <SortableList items={draft.items} onReorder={(items) => update({ items })}>
          {(i, n) => (
            <SortableRow key={i.id} id={i.id} index={n} label={i.name || `item ${n + 1}`} className="border-line bg-white not-first:border-t">
              {(handle) => (
                <div className="flex gap-1 py-4 pr-4 pl-2">
                  {handle}
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex gap-1">
                      <Input aria-label="Item name" placeholder="Item name" value={i.name} onChange={(e) => setItem(i.id, { name: e.target.value })} className="font-medium" />
                      <Button variant="ghost" size="icon" aria-label={`Delete ${i.name || "item"}`} onClick={() => update((d) => ({ items: d.items.filter((x) => x.id !== i.id) }))}><Trash2 /></Button>
                    </div>
                    <Textarea aria-label="Description" placeholder="Description" rows={1} className="min-h-10" value={i.description} onChange={(e) => setItem(i.id, { description: e.target.value })} />
                    <div className="grid grid-cols-[4.5rem_5.5rem_1fr] gap-2">
                      <Field label="Quantity"><NumberInput value={i.qty} onValue={(qty) => setItem(i.id, { qty })} /></Field>
                      <Field label="Unit"><Input value={i.unit} onChange={(e) => setItem(i.id, { unit: e.target.value })} /></Field>
                      <Field label="Price"><NumberInput value={i.price} onValue={(price) => setItem(i.id, { price })} /></Field>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <label className="flex cursor-pointer items-center gap-2 text-sm">
                        <input type="checkbox" className="size-4 accent-brand-600" checked={i.optional} onChange={(e) => setItem(i.id, { optional: e.target.checked, selected: !e.target.checked })} />
                        Client can choose this
                      </label>
                      <span className="tabular text-sm font-semibold">{formatMoney(lineTotal(i), draft.currency)}</span>
                    </div>
                  </div>
                </div>
              )}
            </SortableRow>
          )}
        </SortableList>
        {!draft.items.length && <p className="px-5 py-6 text-sm text-muted">Add your first product or service.</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => add()}><Plus /> Add item</Button>
        {catalogue.length > 0 && (
          <Menu align="start" trigger={<Button variant="secondary" size="sm">Add from catalogue <ChevronDown /></Button>}>
            {catalogue.map((c) => (
              <MenuItem
                key={c.id}
                onClick={() => {
                  // The number would be wrong in another currency, so only the words are copied.
                  const same = c.currency === draft.currency;
                  add({ name: c.name, description: c.description, unit: c.unit, price: same ? c.price : 0 });
                  if (!same) toast.info(`Set a price for ${c.name}`, { description: `Your catalogue has it in ${c.currency}, and this quotation is in ${draft.currency}.` });
                }}
              >
                <span>{c.name}<span className="tabular block text-[13px] text-muted">{formatMoney(c.price, c.currency)} per {c.unit}</span></span>
              </MenuItem>
            ))}
          </Menu>
        )}
      </div>
    </>
  );
}

export function PricingFields({ draft, update }: { draft: Draft; update: Update }) {
  const { discount } = draft;
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Discount">
          <NumberInput value={discount.value} max={discount.type === "percent" ? 100 : undefined} onValue={(value) => update({ discount: { ...discount, value } }, "discount")} />
        </Field>
        <Field label="Discount type">
          <Select
            value={discount.type}
            onChange={(e) => update({ discount: { type: e.target.value as "percent" | "amount", value: 0 } })}
          >
            <option value="percent">Percent</option>
            <option value="amount">Fixed amount</option>
          </Select>
        </Field>
        <Field label="Tax name"><Input value={draft.taxLabel} onChange={(e) => update({ taxLabel: e.target.value }, "taxLabel")} /></Field>
        <Field label="Tax rate (%)"><NumberInput max={100} value={draft.taxRate} onValue={(taxRate) => update({ taxRate }, "taxRate")} /></Field>
      </div>
      <p className="text-[13px] text-muted">The discount comes off before tax is added. Set tax to 0 to leave it out.</p>
    </>
  );
}

