import type { Metadata } from "next";
import { Suspense } from "react";
import { DataGate } from "@/components/shell/data-gate";
import { PageSkeleton } from "@/components/ui/misc";
import { SettingsView } from "@/features/settings/settings-view";

export const metadata: Metadata = { title: "Settings" };

export default function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {searchParams.then(({ tab }) => <DataGate scope="app"><SettingsView key={`${tab ?? ""}`} initialTab={tab} /></DataGate>)}
    </Suspense>
  );
}
