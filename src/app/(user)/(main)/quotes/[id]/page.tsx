import type { Metadata } from "next";
import { Suspense } from "react";
import { DataGate } from "@/components/shell/data-gate";
import { PageSkeleton } from "@/components/ui/misc";
import { QuoteView } from "@/features/quotes/quote-view";

export const metadata: Metadata = { title: "Quotation" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<PageSkeleton />}>{params.then(({ id }) => <DataGate scope="app"><QuoteView id={id} /></DataGate>)}</Suspense>;
}
