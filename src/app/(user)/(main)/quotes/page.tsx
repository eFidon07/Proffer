import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { QuotesView } from "@/features/quotes/quotes-view";

export const metadata: Metadata = { title: "Quotations" };

export default function Page() {
  return <DataGate scope="app"><QuotesView /></DataGate>;
}
