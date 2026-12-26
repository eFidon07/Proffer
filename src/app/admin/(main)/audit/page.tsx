import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { AuditView } from "@/features/admin/audit-view";

export const metadata: Metadata = { title: "Audit log" };

export default function Page() {
  return <DataGate scope="admin"><AuditView /></DataGate>;
}
