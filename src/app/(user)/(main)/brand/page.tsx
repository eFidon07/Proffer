import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { BrandView } from "@/features/settings/brand-view";

export const metadata: Metadata = { title: "Brand kit" };

export default function Page() {
  return <DataGate scope="app"><BrandView /></DataGate>;
}
