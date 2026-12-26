import type { Metadata } from "next";
import { Suspense } from "react";
import { AcceptInvitation } from "@/features/landing/link-pages";

export const metadata: Metadata = {
  title: "Accept invitation",
  robots: { index: false },
  referrer: "no-referrer", // keeps the token out of requests to other sites
};

export default function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  return (
    <Suspense fallback={<div role="status" aria-label="Loading" className="h-80" />}>
      {searchParams.then(({ token }) => {
        const value = typeof token === "string" ? token : "";
        return <AcceptInvitation key={value} token={value} />;
      })}
    </Suspense>
  );
}
