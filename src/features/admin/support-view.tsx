"use client";

import { useState } from "react";
import { toast } from "sonner";
import { TicketThread, ticketStatus } from "@/components/ticket-thread";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { Badge, EmptyState, PageHeader, Table, Tabs, Td, Th } from "@/components/ui/misc";
import { Modal } from "@/components/ui/overlay";
import { timeAgo } from "@/lib/dates";
import type { Ticket } from "@/lib/types";
import { useApp, useData } from "@/stores/app-store";
import { ADMIN_NAME, audit } from "./audit";

const rank = { urgent: 0, normal: 1, low: 2 };
const priority = { urgent: { label: "Urgent", tone: "bad" }, normal: { label: "Normal", tone: "neutral" }, low: { label: "Low", tone: "neutral" } } as const;

export function SupportView() {
  const tickets = useData("tickets");
  const put = useApp((s) => s.put);
  const [tab, setTab] = useState<Ticket["status"]>("open");
  const [openId, setOpenId] = useState("");
  const rows = tickets.filter((t) => t.status === tab).sort((a, b) => rank[a.priority] - rank[b.priority] || a.createdAt.localeCompare(b.createdAt));
  const t = tickets.find((x) => x.id === openId);
  const n = (s: Ticket["status"]) => tickets.filter((x) => x.status === s).length;

  return (
    <>
      <PageHeader title="Support" description="Urgent requests first, then the ones that have waited longest." />
      <Tabs value={tab} onChange={setTab} tabs={(["open", "waiting", "resolved"] as const).map((s) => ({ value: s, label: ticketStatus[s].label, count: n(s) }))} />
      {rows.length ? (
        <Table className="mt-3">
          <thead><tr><Th>Request</Th><Th className="hidden md:table-cell">From</Th><Th className="hidden sm:table-cell">About</Th><Th>Priority</Th><Th className="hidden md:table-cell">Opened</Th></tr></thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id} className="hover:bg-panel">
                <Td><button type="button" className="text-left" onClick={() => setOpenId(x.id)}><span className="font-medium hover:underline">{x.subject}</span><span className="block text-[13px] text-muted">{x.id}</span></button></Td>
                <Td className="hidden md:table-cell">{x.userName}</Td>
                <Td className="hidden sm:table-cell">{x.category}</Td>
                <Td><Badge tone={priority[x.priority].tone}>{priority[x.priority].label}</Badge></Td>
                <Td className="hidden md:table-cell">{timeAgo(x.createdAt)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : <EmptyState title={tab === "open" ? "Inbox clear" : "Nothing here"} body="Requests arrive from the Help page in the user app." />}

      <Modal
        side open={!!t} onOpenChange={(o) => !o && setOpenId("")} title={t?.subject ?? ""} description={t && `${t.userName}, ${t.userEmail}`}
        footer={t && (t.status === "resolved"
          ? <Button variant="secondary" onClick={() => void put("tickets", { ...t, status: "open" })}>Reopen</Button>
          : <Button onClick={() => void put("tickets", { ...t, status: "resolved" }).then((ok) => { if (ok) { audit("Support", "Resolved request", t.id); toast.success("Request resolved"); setOpenId(""); } })}>Mark as resolved</Button>)}
      >
        {t && (
          <div className="space-y-6">
            <Field label="Priority"><Select value={t.priority} onChange={(e) => void put("tickets", { ...t, priority: e.target.value as Ticket["priority"] })}>{Object.entries(priority).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></Field>
            <TicketThread key={t.id} ticket={t} as="admin" author={ADMIN_NAME} onReply={() => toast.success("Reply sent")} />
          </div>
        )}
      </Modal>
    </>
  );
}
