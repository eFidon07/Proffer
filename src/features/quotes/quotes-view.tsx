"use client";

import { Archive, ArchiveRestore, Copy, Download, Eye, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { SearchInput, Select } from "@/components/ui/field";
import { EmptyState, PageHeader, StatusBadge, Table, Tabs, Td, Th, statusLabel } from "@/components/ui/misc";
import { Menu, MenuItem, MenuSeparator, useConfirm } from "@/components/ui/overlay";
import { OlderQuotes, useParts } from "@/components/ui/paging";
import { formatDate, timeAgoInline } from "@/lib/dates";
import { formatMoney, statusOf, totals } from "@/lib/money";
import { duplicateQuote } from "@/lib/quotes";
import type { Quote, QuoteStatus } from "@/lib/types";
import { downloadCsv, plural } from "@/lib/utils";
import { useApp, useCan, useData } from "@/stores/app-store";

type Filter = "all" | QuoteStatus | "archived";
const filters: Filter[] = ["all", "draft", "sent", "viewed", "accepted", "declined", "expired", "archived"];
const sorts = {
  updated: { label: "Last updated", by: (a: Quote, b: Quote) => b.updatedAt.localeCompare(a.updatedAt) },
  value: { label: "Highest value", by: (a: Quote, b: Quote) => totals(b).total - totals(a).total },
  expiry: { label: "Expiring soonest", by: (a: Quote, b: Quote) => a.validUntil.localeCompare(b.validUntil) },
};

export function QuotesView() {
  const quotes = useData("quotes");
  const { put, remove } = useApp.getState();
  const router = useRouter();
  const { ask, dialog } = useConfirm();
  const can = useCan();
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<keyof typeof sorts>("updated");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const q = useDeferredValue(query.trim().toLowerCase());

  const inFilter = (x: Quote, f: Filter) => (f === "archived" ? x.archived : !x.archived && (f === "all" || statusOf(x) === f));
  const rows = quotes
    .filter((x) => inFilter(x, filter))
    .filter((x) => !q || [x.title, x.number, x.client.name, x.client.company].some((s) => s.toLowerCase().includes(q)))
    .sort(sorts[sort].by);
  const { visible, more } = useParts(rows, `${filter} ${sort} ${q}`);
  const chosen = rows.filter((r) => picked.includes(r.id));

  const exportRows = (list: Quote[]) => {
    downloadCsv("quotations.csv", [
      ["Number", "Title", "Client", "Company", "Status", "Issued", "Valid until", "Currency", "Total"],
      ...list.map((x) => [x.number, x.title, x.client.name, x.client.company, statusLabel(statusOf(x)), x.issueDate, x.validUntil, x.currency, totals(x).total]),
    ]);
    toast.success(`Exported ${plural(list.length, "quotation")}`);
  };
  /** Counts only what was really saved. Each failure shows its own message. */
  const report = async (jobs: Promise<boolean>[], verb: string) => {
    const done = (await Promise.all(jobs)).filter(Boolean).length;
    if (done) toast.success(`${verb} ${plural(done, "quotation")}`);
  };
  const archive = (list: Quote[], archived: boolean) => {
    setPicked([]);
    void report(list.map((x) => put("quotes", { ...x, archived })), archived ? "Archived" : "Restored");
  };
  const del = (all: Quote[]) => {
    // Accepted quotations are a record of what was agreed, so they can be archived but not deleted.
    const list = all.filter((x) => x.status !== "accepted");
    const kept = all.length - list.length;
    if (!list.length) return toast.info("Accepted quotations are kept as a record. Archive them instead.");
    ask({
      title: list.length === 1 ? `Delete ${list[0].number}?` : `Delete ${plural(list.length, "quotation")}?`,
      body: `This removes the quotation and its history, and the client link stops working. It cannot be undone.${kept ? ` ${plural(kept, "accepted quotation")} will be kept as a record.` : ""}`,
      action: "Delete",
      danger: true,
      run: () => {
        setPicked([]);
        void report(list.map((x) => remove("quotes", x.id)), "Deleted");
      },
    });
  };

  return (
    <>
      <PageHeader
        title="Quotations"
        actions={
          <>
            <Button variant="secondary" onClick={() => exportRows(rows)} disabled={!rows.length}><Download /> Export CSV</Button>
            {can.edit && <ButtonLink href="/quotes/new"><Plus /> New quotation</ButtonLink>}
          </>
        }
      />
      <OlderQuotes />
      <Tabs
        value={filter}
        onChange={(f) => { setFilter(f); setPicked([]); }}
        tabs={filters.map((f) => ({ value: f, label: f === "all" ? "All" : f === "archived" ? "Archived" : statusLabel(f), count: quotes.filter((x) => inFilter(x, f)).length }))}
      />
      <div className="flex flex-wrap items-center gap-3 py-4">
        <SearchInput label="Search by title, number or client" value={query} onChange={(e) => setQuery(e.target.value)} className="min-w-60 flex-1 sm:max-w-sm" />
        <Select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof sorts)} className="w-44">
          {Object.entries(sorts).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </Select>
      </div>

      {chosen.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-md bg-brand-100 py-1.5 pr-2 pl-4 text-sm">
          <span className="mr-auto font-medium">{chosen.length} selected</span>
          <Button variant="ghost" size="sm" onClick={() => exportRows(chosen)}><Download /> Export</Button>
          {can.edit && <><Button variant="ghost" size="sm" onClick={() => archive(chosen, filter !== "archived")}>{filter === "archived" ? <><ArchiveRestore /> Restore</> : <><Archive /> Archive</>}</Button>
          <Button variant="danger-quiet" size="sm" onClick={() => del(chosen)}><Trash2 /> Delete</Button></>}
        </div>
      )}

      {rows.length ? (
        <Table>
          <thead>
            <tr>
              <Th className="w-9 max-sm:hidden">
                <input
                  type="checkbox"
                  aria-label="Select all"
                  className="size-4 align-middle accent-brand-600"
                  checked={chosen.length >= visible.length}
                  onChange={(e) => setPicked(e.target.checked ? visible.map((r) => r.id) : [])}
                />
              </Th>
              <Th>Quotation</Th>
              <Th className="hidden md:table-cell">Client</Th>
              <Th>Status</Th>
              <Th className="hidden lg:table-cell">Valid until</Th>
              <Th className="hidden text-right sm:table-cell">Total</Th>
              <Th><span className="sr-only">Actions</span></Th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const s = statusOf(r);
              return (
                <tr key={r.id} className="hover:bg-panel">
                  <Td className="max-sm:hidden">
                    <input
                      type="checkbox"
                      aria-label={`Select ${r.number}`}
                      className="size-4 align-middle accent-brand-600"
                      checked={picked.includes(r.id)}
                      onChange={(e) => setPicked((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))}
                    />
                  </Td>
                  <Td>
                    <Link href={`/quotes/${r.id}`} className="font-medium hover:underline">{r.title}</Link>
                    <div className="text-[13px] text-muted">{r.number}, updated {timeAgoInline(r.updatedAt)}</div>
                    <div className="tabular font-medium sm:hidden">{formatMoney(totals(r).total, r.currency)}</div>
                  </Td>
                  <Td className="hidden md:table-cell">{r.client.name || "No client yet"}<div className="text-[13px] text-muted">{r.client.company}</div></Td>
                  <Td><StatusBadge status={s} /></Td>
                  <Td className="hidden whitespace-nowrap lg:table-cell">{formatDate(r.validUntil)}</Td>
                  <Td className="tabular hidden text-right font-medium whitespace-nowrap sm:table-cell">{formatMoney(totals(r).total, r.currency)}</Td>
                  <Td className="w-10">
                    <Menu trigger={<Button variant="ghost" size="icon" aria-label={`Actions for ${r.number}`}><MoreHorizontal /></Button>}>
                      <MenuItem href={`/quotes/${r.id}`}><Eye /> View</MenuItem>
                      {can.edit && <>
                      {s !== "accepted" && s !== "declined" && <MenuItem href={`/quotes/${r.id}/edit`}><Pencil /> Edit</MenuItem>}
                      <MenuItem onClick={() => void duplicateQuote(r).then((c) => { if (!c) return; toast.success(`Created ${c.number}`); router.push(`/quotes/${c.id}/edit`); })}><Copy /> Duplicate</MenuItem>
                      <MenuItem onClick={() => archive([r], !r.archived)}>{r.archived ? <><ArchiveRestore /> Restore</> : <><Archive /> Archive</>}</MenuItem>
                      {s !== "accepted" && <MenuSeparator />}
                      {s !== "accepted" && <MenuItem danger onClick={() => del([r])}><Trash2 /> Delete</MenuItem>}
                      </>}
                    </Menu>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      ) : q ? (
        <EmptyState title={`Nothing matches “${query}”`} body="Try a client name or a quotation number." action={<Button variant="secondary" onClick={() => setQuery("")}>Clear search</Button>} />
      ) : (
        <EmptyState title="No quotations here yet" body={can.edit ? "Start from a finished template and swap in your own items and prices." : "Quotations your team creates appear here."} action={can.edit && <ButtonLink href="/quotes/new">New quotation</ButtonLink>} />
      )}
      {more}
      {dialog}
    </>
  );
}
