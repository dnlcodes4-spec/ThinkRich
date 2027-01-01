"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { FullPageMessage } from "@/components/ui/full-page-message";

// Error boundary for every /app/* route. Says what happened in plain words and
// offers the two useful moves: try again, or go home. It never shows the raw
// error text, which can leak query or schema detail.
export default function AppError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  // Next 16: re-fetches and re-renders the segment. `reset` only re-renders on
  // the client, so a page that failed on the server would fail again.
  unstable_retry: () => void;
}) {
  useEffect(() => {
    // Surfaces in the server/browser logs for diagnosis; the digest ties a
    // client report back to the server-side stack.
    console.error("App route error:", error.digest ?? error.message);
  }, [error]);

  return (
    <FullPageMessage
      drawing="broken"
      title="This page did not load"
      actions={
        <>
          <Button onClick={() => unstable_retry()}>Try again</Button>
          <Link href="/app" className={buttonClasses({ variant: "secondary" })}>
            Go to home
          </Link>
        </>
      }
      note={error.digest ? <>Reference for support: {error.digest}</> : undefined}
    >
      It is usually temporary. If it keeps happening, tell your coordinator.
    </FullPageMessage>
  );
}
