import type { Metadata } from "next";
import { Suspense } from "react";
import { QuoteEditorPage } from "@/features/quotes/quote-editor";

export const metadata: Metadata = { title: "Edit quotation" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<div role="status" aria-label="Loading" className="h-dvh bg-brand-50" />}>{params.then(({ id }) => <QuoteEditorPage id={id} />)}</Suspense>;
}
