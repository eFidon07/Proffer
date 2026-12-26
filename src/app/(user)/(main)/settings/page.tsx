import type { Metadata } from "next";
import { Suspense } from "react";
import { DataGate } from "@/components/shell/data-gate";
import { PageSkeleton } from "@/components/ui/misc";
import { SettingsView } from "@/features/settings/settings-view";

export const metadata: Metadata = { title: "Settings" };

export default function Page({ searchParams }: { searchParams: Promise<{ tab?: string; payment?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {searchParams.then(({ tab, payment }) => <DataGate scope="app"><SettingsView key={`${tab ?? ""}`} initialTab={tab} payment={/^[\w-]+/.exec(String(payment ?? ""))?.[0]} /></DataGate>)}
    </Suspense>
  );
}
