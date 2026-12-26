"use client";

import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchInput, Select } from "@/components/ui/field";
import { EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/dates";
import { downloadCsv } from "@/lib/utils";
import { useApp, useData } from "@/stores/app-store";

export function AuditView() {
  // The server writes the log, so fetch what was added since the last load.
  useEffect(() => void useApp.getState().load("admin", { silent: true }), []);
  const log = useData("audit");
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");
  const q = query.trim().toLowerCase();
  const rows = log.filter((a) => (!area || a.area === area) && (!q || `${a.actor} ${a.action} ${a.target}`.toLowerCase().includes(q)));
  return (
    <>
      <PageHeader title="Audit log" description="Every change made by an admin. Entries cannot be edited." actions={<Button variant="secondary" disabled={!rows.length} onClick={() => downloadCsv("audit-log.csv", [["When", "Admin", "Action", "Target", "Area"], ...rows.map((a) => [a.at, a.actor, a.action, a.target, a.area])])}><Download /> Export CSV</Button>} />
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchInput label="Search the log" value={query} onChange={(e) => setQuery(e.target.value)} className="min-w-60 flex-1 sm:max-w-sm" />
        <Select aria-label="Area" value={area} onChange={(e) => setArea(e.target.value)} className="w-44"><option value="">All areas</option>{["Users", "Templates", "Billing", "Moderation", "Support", "Settings"].map((x) => <option key={x}>{x}</option>)}</Select>
      </div>
      {rows.length ? (
        <Table>
          <thead><tr><Th>Action</Th><Th>Target</Th><Th className="hidden sm:table-cell">Area</Th><Th className="hidden md:table-cell">Admin</Th><Th>When</Th></tr></thead>
          <tbody>{rows.map((a) => <tr key={a.id}><Td className="font-medium">{a.action}</Td><Td>{a.target}</Td><Td className="hidden sm:table-cell">{a.area}</Td><Td className="hidden md:table-cell">{a.actor}</Td><Td className="whitespace-nowrap">{formatDateTime(a.at)}</Td></tr>)}</tbody>
        </Table>
      ) : <EmptyState title="No entries match" body="Try another area or search." />}
    </>
  );
}
