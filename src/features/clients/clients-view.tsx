"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/field";
import { Avatar, EmptyState, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui/misc";
import { Modal, useConfirm } from "@/components/ui/overlay";
import { OlderQuotes, useParts } from "@/components/ui/paging";
import { formatDate } from "@/lib/dates";
import { formatMoney, statusOf, totals } from "@/lib/money";
import type { Client, CurrencyCode, Quote } from "@/lib/types";
import { plural } from "@/lib/utils";
import { useApp, useCan, useData } from "@/stores/app-store";
import { ClientDialog } from "./client-dialog";

/** Adds up accepted work per currency, because amounts in different currencies cannot be summed. */
function wonBy(quotes: Quote[]) {
  const sums = new Map<CurrencyCode, number>();
  quotes.filter((q) => q.status === "accepted").forEach((q) => sums.set(q.currency, (sums.get(q.currency) ?? 0) + totals(q).total));
  return [...sums].map(([c, n]) => formatMoney(n, c)).join(" + ") || "None yet";
}

export function ClientsView({ openId = "" }: { openId?: string }) {
  const clients = useData("clients");
  const quotes = useData("quotes");
  const remove = useApp((s) => s.remove);
  const { ask, dialog } = useConfirm();
  const can = useCan();
  const [query, setQuery] = useState("");
  const [viewing, setViewing] = useState(openId);
  const [editing, setEditing] = useState<{ open: boolean; client?: Client }>({ open: false });
  const q = query.trim().toLowerCase();
  const rows = clients.filter((c) => !q || [c.name, c.company, c.email].some((s) => s.toLowerCase().includes(q)));
  const { visible, more } = useParts(rows, q);
  const byClient = new Map<string, Quote[]>();
  for (const x of quotes) {
    const list = byClient.get(x.clientId);
    if (list) list.push(x);
    else byClient.set(x.clientId, [x]);
  }
  const current = clients.find((c) => c.id === viewing);
  const theirs = quotes.filter((x) => x.clientId === viewing);

  return (
    <>
      <PageHeader title="Clients" description="Save details once and they fill in on every quotation." actions={can.edit && <Button onClick={() => setEditing({ open: true })}><Plus /> Add client</Button>} />
      <OlderQuotes />
      <SearchInput label="Search clients" value={query} onChange={(e) => setQuery(e.target.value)} className="mb-4 max-w-sm" />
      {rows.length ? (
        <Table>
          <thead><tr><Th>Client</Th><Th className="hidden md:table-cell">Email</Th><Th className="text-right">Quotations</Th><Th className="hidden text-right sm:table-cell">Won</Th></tr></thead>
          <tbody>
            {visible.map((c) => {
              const list = byClient.get(c.id) ?? [];
              return (
                <tr key={c.id} className="hover:bg-panel">
                  <Td>
                    <button type="button" onClick={() => setViewing(c.id)} className="flex items-center gap-3 text-left">
                      <Avatar name={c.name} />
                      <span><span className="block font-medium hover:underline">{c.name}</span><span className="block text-[13px] text-muted">{c.company}</span></span>
                    </button>
                  </Td>
                  <Td className="hidden text-muted md:table-cell">{c.email}</Td>
                  <Td className="tabular text-right">{list.length}</Td>
                  <Td className="tabular hidden text-right font-medium sm:table-cell">{wonBy(list)}</Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState title={q ? "No client matches that" : can.edit ? "Add your first client" : "No clients yet"} body={q ? "Check the spelling, or search by company." : !can.edit ? "Clients your team adds appear here." : "Their name, address and contact details will fill in on each quotation."} action={!q && can.edit && <Button onClick={() => setEditing({ open: true })}>Add client</Button>} />
      )}

      {more}
      <Modal
        side
        open={!!current}
        onOpenChange={(o) => !o && setViewing("")}
        title={current?.name ?? ""}
        description={current?.company}
        footer={
          current && can.edit && (
            <>
              <Button
                variant="danger-quiet"
                className="mr-auto"
                onClick={() => ask({
                  title: `Delete ${current.name}?`,
                  body: theirs.length ? `Their ${plural(theirs.length, "quotation")} will stay, with the details already printed on them.` : "Their details will be removed from your client list.",
                  action: "Delete client", danger: true,
                  run: () => { setViewing(""); void remove("clients", current.id).then((ok) => ok && toast.success("Client deleted")); },
                })}
              ><Trash2 /> Delete</Button>
              <Button variant="secondary" onClick={() => setEditing({ open: true, client: current })}><Pencil /> Edit</Button>
              <ButtonLink href={`/quotes/new?client=${current.id}`} onClick={() => setViewing("")}>New quotation</ButtonLink>
            </>
          )
        }
      >
        {current && (
          <div className="space-y-7 text-sm">
            <dl className="space-y-3">
              {[["Email", current.email], ["Phone", current.phone], ["Address", current.address], ["Client since", formatDate(current.createdAt)], ["Won so far", wonBy(theirs)]].map(([k, v]) => (
                <div key={k} className="grid grid-cols-[7rem_1fr] gap-3"><dt className="text-muted">{k}</dt><dd className="tabular break-words">{v || "Not added"}</dd></div>
              ))}
            </dl>
            {current.note && <p className="bg-canary-50 p-3">{current.note}</p>}
            <div>
              <h3 className="mb-2 font-serif text-base">Quotations</h3>
              <ul className="border-t border-line">
                {theirs.map((x) => (
                  <li key={x.id} className="border-b border-line">
                    <Link href={`/quotes/${x.id}`} onClick={() => setViewing("")} className="flex items-center justify-between gap-3 py-3 hover:bg-panel">
                      <span className="min-w-0"><span className="block truncate font-medium">{x.title}</span><span className="tabular text-[13px] text-muted">{x.number}, {formatMoney(totals(x).total, x.currency)}</span></span>
                      <StatusBadge status={statusOf(x)} />
                    </Link>
                  </li>
                ))}
                {!theirs.length && <li className="py-4 text-muted">Nothing sent yet.</li>}
              </ul>
            </div>
          </div>
        )}
      </Modal>
      <ClientDialog key={editing.client?.id ?? "new"} open={editing.open} onOpenChange={(open) => setEditing((s) => ({ ...s, open }))} client={editing.client} />
      {dialog}
    </>
  );
}
