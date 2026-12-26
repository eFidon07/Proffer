import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { BillingView } from "@/features/admin/billing-view";

export const metadata: Metadata = { title: "Plans and billing" };

export default function Page() {
  return <DataGate scope="admin"><BillingView /></DataGate>;
}
