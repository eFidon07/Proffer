import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { SupportView } from "@/features/admin/support-view";

export const metadata: Metadata = { title: "Support" };

export default function Page() {
  return <DataGate scope="admin"><SupportView /></DataGate>;
}
