"use client";

import { ButtonLink } from "@/components/ui/button";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/misc";
import { useApp } from "@/stores/app-store";

/** A quotation that is not in the store may still be on its way, so this says it is gone only once that is certain. */
export function MissingQuote() {
  const older = useApp((s) => s.older);
  const retry = useApp((s) => s.loadOlder);
  if (older === "loading") return <PageSkeleton />;
  if (older === "failed") return <ErrorState message="This quotation did not load." onRetry={() => void retry()} />;
  return <EmptyState title="This quotation no longer exists" body="It may have been deleted." action={<ButtonLink href="/quotes">All quotations</ButtonLink>} />;
}
