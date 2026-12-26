import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { OverviewView } from "@/features/admin/overview-view";

export const metadata: Metadata = { title: "Overview" };

export default function Page() {
  return <DataGate scope="admin"><OverviewView /></DataGate>;
}
