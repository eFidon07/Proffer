import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { ReportsView } from "@/features/admin/reports-view";

export const metadata: Metadata = { title: "Reports" };

export default function Page() {
  return <DataGate scope="admin"><ReportsView /></DataGate>;
}
