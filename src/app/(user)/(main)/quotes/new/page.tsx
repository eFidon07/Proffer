import type { Metadata } from "next";
import { Suspense } from "react";
import { DataGate } from "@/components/shell/data-gate";
import { PageSkeleton } from "@/components/ui/misc";
import { NewQuoteView } from "@/features/quotes/new-quote-view";

export const metadata: Metadata = { title: "New quotation" };

export default function Page({ searchParams }: { searchParams: Promise<{ template?: string; client?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {searchParams.then(({ template, client }) => <DataGate scope="app"><NewQuoteView key={`${template ?? ""}-${client ?? ""}`} templateId={template} clientId={client} /></DataGate>)}
    </Suspense>
  );
}
