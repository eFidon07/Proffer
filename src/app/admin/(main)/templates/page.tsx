import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { AdminTemplatesView } from "@/features/admin/templates-view";

export const metadata: Metadata = { title: "Templates" };

export default function Page() {
  return <DataGate scope="admin"><AdminTemplatesView /></DataGate>;
}
