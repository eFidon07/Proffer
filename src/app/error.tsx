"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/misc";
import { reportError } from "@/lib/report-error";

export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => reportError(error), [error]);
  return <ErrorState message="Something went wrong on our side." onRetry={retry} />;
}
