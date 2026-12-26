import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { HelpView } from "@/features/settings/help-view";

export const metadata: Metadata = { title: "Help" };

export default function Page() {
  return <DataGate scope="app"><HelpView /></DataGate>;
}
