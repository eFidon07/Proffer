"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, NumberInput, Textarea } from "@/components/ui/field";
import { Badge, PageHeader, Switch, Table, TabPanel, Tabs, Td, Th } from "@/components/ui/misc";
import { Modal, useConfirm } from "@/components/ui/overlay";
import { formatDate } from "@/lib/dates";
import { features } from "@/lib/features";
import { formatMoney } from "@/lib/money";
import type { Payment, Plan } from "@/lib/types";
import { plural } from "@/lib/utils";
import { useApp, useData } from "@/stores/app-store";
import { audit } from "./audit";
import { planNames } from "./users-view";

const state = { paid: { label: "Paid", tone: "good" }, failed: { label: "Failed", tone: "bad" }, refunded: { label: "Refunded", tone: "neutral" } } as const;

export function BillingView() {
  const payments = useData("payments");
  const plans = useData("plans");
  const put = useApp((s) => s.put);
  const { ask, dialog } = useConfirm();
  const [tab, setTab] = useState<"payments" | "plans">("payments");
  const [editing, setEditing] = useState<Plan | null>(null);
  const [open, setOpen] = useState(false);
  const set = (p: Partial<Plan>) => setEditing((x) => x && { ...x, ...p });

  // INTEGRATION: refunds and retries should go through your payment provider.
  const settle = async (p: Payment, status: Payment["status"], action: string) => {
    if (await put("payments", { ...p, status })) {
      audit("Billing", action, p.id);
      toast.success(`${action}: ${p.id}`);
    }
  };

  return (
    <>
      <PageHeader title="Plans and billing" />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "payments", label: "Payments" }, { value: "plans", label: "Plans" }]}>
        <TabPanel value="payments" className="pt-3">
          <Table>
            <thead><tr><Th>Payment</Th><Th>Customer</Th><Th className="hidden md:table-cell">Method</Th><Th>Status</Th><Th className="text-right">Amount</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-panel">
                  <Td className="tabular whitespace-nowrap">{p.id}<div className="text-[13px] text-muted">{formatDate(p.at)}</div></Td>
                  <Td>{p.userName}<div className="text-[13px] text-muted">{planNames[p.plan]}</div></Td>
                  <Td className="hidden md:table-cell">{p.method}</Td>
                  <Td><Badge tone={state[p.status].tone}>{state[p.status].label}</Badge></Td>
                  <Td className="tabular text-right font-medium">{formatMoney(p.amount)}</Td>
                  <Td className="w-24 text-right">
                    {features.refunds && p.status === "paid" && <Button variant="ghost" size="sm" aria-label={`Refund ${p.id}`} onClick={() => ask({ title: `Refund ${formatMoney(p.amount)} to ${p.userName}?`, body: "The full amount goes back to the original payment method. This cannot be undone.", action: "Refund payment", danger: true, run: () => void settle(p, "refunded", "Refunded payment") })}>Refund</Button>}
                    {features.refunds && p.status === "failed" && <Button variant="ghost" size="sm" aria-label={`Retry ${p.id}`} onClick={() => void settle(p, "paid", "Retried payment")}>Retry</Button>}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TabPanel>
        <TabPanel value="plans" className="pt-3">
          <Table>
            <thead><tr><Th>Plan</Th><Th className="text-right">Price per month</Th><Th className="hidden sm:table-cell">Quotations</Th><Th className="hidden sm:table-cell">People</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id}>
                  <Td><span className="font-medium">{p.name}</span><div className="text-[13px] text-muted">{p.blurb}</div></Td>
                  <Td className="tabular text-right">{p.price ? formatMoney(p.price) : "Free"}</Td>
                  <Td className="hidden sm:table-cell">{p.quotesPerMonth ? `${p.quotesPerMonth} a month` : "Unlimited"}</Td>
                  <Td className="hidden sm:table-cell">{plural(p.seats, "seat")}</Td>
                  <Td className="text-right"><Button variant="secondary" size="sm" aria-label={`Edit ${p.name}`} onClick={() => { setEditing(p); setOpen(true); }}><Pencil /> Edit</Button></Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TabPanel>
      </Tabs>
      <Modal open={open} onOpenChange={setOpen} title={`Edit ${editing?.name ?? "plan"}`} description="Price changes apply to new subscriptions. Current subscribers keep their price until renewal.">
        {editing && (
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              void put("plans", { ...editing, features: editing.features.map((f) => f.trim()).filter(Boolean) }).then((ok) => { if (ok) { audit("Billing", "Edited plan", editing.name); toast.success("Plan saved"); } });
              setOpen(false);
            }}
          >
            <Field label="Name"><Input required value={editing.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label="Price per month (NGN)"><NumberInput value={editing.price} onValue={(price) => set({ price })} /></Field>
            <Field label="Short description" className="sm:col-span-2"><Input value={editing.blurb} onChange={(e) => set({ blurb: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Switch label="Unlimited quotations" checked={editing.quotesPerMonth === null} onChange={(v) => set({ quotesPerMonth: v ? null : 5 })} /></div>
            {editing.quotesPerMonth !== null && <Field label="Quotations a month"><NumberInput min={1} value={editing.quotesPerMonth} onValue={(quotesPerMonth) => set({ quotesPerMonth })} /></Field>}
            <Field label="Seats"><NumberInput min={1} value={editing.seats} onValue={(seats) => set({ seats })} /></Field>
            <Field label="Features" hint="One per line" className="sm:col-span-2"><Textarea rows={5} value={editing.features.join("\n")} onChange={(e) => set({ features: e.target.value.split("\n") })} /></Field>
            <div className="flex justify-end sm:col-span-2"><Button type="submit">Save plan</Button></div>
          </form>
        )}
      </Modal>
      {dialog}
    </>
  );
}
