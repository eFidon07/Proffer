"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/misc";

export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    // INTEGRATION: send this to your error tracker.
    console.error(error);
  }, [error]);
  return <ErrorState message="Something went wrong on our side." onRetry={retry} />;
}
