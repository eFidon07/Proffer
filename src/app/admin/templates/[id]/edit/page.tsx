import type { Metadata } from "next";
import { Suspense } from "react";
import { TemplateEditorPage } from "@/features/admin/template-editor";

export const metadata: Metadata = { title: "Edit template" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<div role="status" aria-label="Loading" className="h-dvh bg-brand-50" />}>{params.then(({ id }) => <TemplateEditorPage id={id} />)}</Suspense>;
}
