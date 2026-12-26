import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { CatalogueView } from "@/features/settings/catalogue-view";

export const metadata: Metadata = { title: "Catalogue" };

export default function Page() {
  return <DataGate scope="app"><CatalogueView /></DataGate>;
}
