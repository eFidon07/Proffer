import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { TemplatesView } from "@/features/templates/templates-view";

export const metadata: Metadata = { title: "Templates" };

export default function Page() {
  return <DataGate scope="app"><TemplatesView /></DataGate>;
}
