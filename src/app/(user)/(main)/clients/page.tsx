import type { Metadata } from "next";
import { Suspense } from "react";
import { DataGate } from "@/components/shell/data-gate";
import { PageSkeleton } from "@/components/ui/misc";
import { ClientsView } from "@/features/clients/clients-view";

export const metadata: Metadata = { title: "Clients" };

export default function Page({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {searchParams.then(({ open }) => <DataGate scope="app"><ClientsView key={`${open ?? ""}`} openId={open} /></DataGate>)}
    </Suspense>
  );
}
