import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { DashboardView } from "@/features/quotes/dashboard-view";

export const metadata: Metadata = { title: "Home" };

export default function Page() {
  return <DataGate scope="app"><DashboardView /></DataGate>;
}
