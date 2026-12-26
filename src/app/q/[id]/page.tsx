import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientView } from "@/features/public/client-view";

export const metadata: Metadata = { title: "Quotation", robots: { index: false } };

export default function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ preview?: string; print?: string }>;
}) {
  return (
    <div className="min-h-dvh bg-brand-50 print:min-h-0 print:bg-transparent">
      <Suspense fallback={<div role="status" aria-label="Loading quotation" className="h-dvh" />}>
        {Promise.all([params, searchParams]).then(([{ id }, { preview, print }]) => (
          <ClientView key={id} id={id} preview={preview === "1"} print={print === "1"} />
        ))}
      </Suspense>
    </div>
  );
}
