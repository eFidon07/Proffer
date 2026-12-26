import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientView } from "@/features/public/client-view";
import { site } from "@/lib/site";

const title = "Quotation";
const description = "Open it to read it, ask a question or accept it online.";
/** What WhatsApp and email show beside the link. It says nothing about the quotation itself. */
export const metadata: Metadata = {
  title, description, robots: { index: false },
  openGraph: { title: "You have received a quotation", description, siteName: site.name, type: "website" },
};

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
