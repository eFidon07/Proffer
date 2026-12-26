"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader, Table, Tabs, Td, Th } from "@/components/ui/misc";
import { Modal, useConfirm } from "@/components/ui/overlay";
import { formatDateTime, timeAgo } from "@/lib/dates";
import type { Report } from "@/lib/types";
import { useApp, useData } from "@/stores/app-store";
import { audit } from "./audit";

const state = { open: { label: "Open", tone: "warn" }, cleared: { label: "Cleared", tone: "good" }, removed: { label: "Quotation removed", tone: "bad" } } as const;

export function ReportsView() {
  const reports = useData("reports");
  const users = useData("users");
  const put = useApp((s) => s.put);
  const { ask, dialog } = useConfirm();
  const [tab, setTab] = useState<"open" | "closed">("open");
  const [openId, setOpenId] = useState("");
  const rows = reports.filter((r) => (r.status === "open") === (tab === "open"));
  const r = reports.find((x) => x.id === openId);
  const owner = users.find((u) => u.email === r?.ownerEmail);

  const close = async (x: Report, status: "cleared" | "removed") => {
    if (!(await put("reports", { ...x, status }))) return;
    audit("Moderation", status === "cleared" ? "Cleared report" : "Removed quotation", x.quoteNumber);
    toast.success(status === "cleared" ? "Report cleared" : "Quotation removed");
    setOpenId("");
  };

  return (
    <>
      <PageHeader title="Reports" description="Quotations that clients have flagged as suspicious or unwanted." />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "open", label: "Open", count: reports.filter((x) => x.status === "open").length }, { value: "closed", label: "Closed", count: reports.filter((x) => x.status !== "open").length }]} />
      {rows.length ? (
        <Table className="mt-3">
          <thead><tr><Th>Reason</Th><Th>Quotation</Th><Th className="hidden md:table-cell">Reported by</Th><Th className="hidden sm:table-cell">When</Th>{tab === "closed" && <Th>Outcome</Th>}</tr></thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id} className="hover:bg-panel">
                <Td><button type="button" className="text-left font-medium hover:underline" onClick={() => setOpenId(x.id)}>{x.reason}</button></Td>
                <Td>{x.quoteNumber}<div className="text-[13px] text-muted">{x.business}</div></Td>
                <Td className="hidden md:table-cell">{x.reportedBy}</Td>
                <Td className="hidden sm:table-cell">{timeAgo(x.at)}</Td>
                {tab === "closed" && <Td><Badge tone={state[x.status].tone}>{state[x.status].label}</Badge></Td>}
              </tr>
            ))}
          </tbody>
        </Table>
      ) : <EmptyState title={tab === "open" ? "Nothing to review" : "No closed reports yet"} body="Reports arrive from the link at the bottom of each client page." />}

      <Modal
        side open={!!r} onOpenChange={(o) => !o && setOpenId("")} title={r?.reason ?? ""} description={r && `${r.quoteNumber} from ${r.business}`}
        footer={r?.status === "open" && (
          <>
            <Button variant="secondary" onClick={() => void close(r, "cleared")}>No problem found</Button>
            <Button variant="danger" onClick={() => ask({ title: `Remove ${r.quoteNumber}?`, body: "The client link stops working. The business is told that it broke the terms of use.", action: "Remove quotation", danger: true, run: () => void close(r, "removed") })}>Remove quotation</Button>
          </>
        )}
      >
        {r && (
          <div className="space-y-6 text-sm">
            <blockquote className="bg-canary-50 p-4 leading-relaxed">{r.detail}</blockquote>
            <dl className="space-y-3">
              {[["Reported by", r.reportedBy], ["Received", formatDateTime(r.at)], ["Business owner", r.ownerEmail], ["Other reports", String(reports.filter((x) => x.ownerEmail === r.ownerEmail && x.id !== r.id).length)]].map(([k, v]) => <div key={k} className="grid grid-cols-[8rem_1fr] gap-3"><dt className="text-muted">{k}</dt><dd className="break-words">{v}</dd></div>)}
            </dl>
            {owner && owner.status === "active" && (
              <Button variant="danger-quiet" className="-ml-4" onClick={() => ask({ title: `Suspend ${owner.business}?`, body: "They cannot sign in, and all their client links stop working until you restore the account.", action: "Suspend account", danger: true, run: () => void put("users", { ...owner, status: "suspended" }).then((ok) => { if (ok) { audit("Users", "Suspended account", owner.business); toast.success("Account suspended"); } }) })}>Suspend this business</Button>
            )}
            {owner?.status === "suspended" && <p className="text-muted">This business is already suspended.</p>}
          </div>
        )}
      </Modal>
      {dialog}
    </>
  );
}
