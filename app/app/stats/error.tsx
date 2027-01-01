"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { FullPageMessage } from "@/components/ui/full-page-message";

// Scoped boundary for the statistics route. The charts and the map each run their
// own queries and computation, so a failure here should not fall all the way to
// the app-wide boundary. Plain words, a retry, and never the raw error text.
export default function StatsError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  // Next 16: re-fetches the segment; `reset` would only re-render the client.
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error("Stats route error:", error.digest ?? error.message);
  }, [error]);

  return (
    <FullPageMessage
      drawing="broken"
      title="Statistics did not load"
      actions={<Button onClick={() => unstable_retry()}>Try again</Button>}
      note={error.digest ? <>Reference for support: {error.digest}</> : undefined}
    >
      It is usually temporary. If it keeps happening, tell your coordinator.
    </FullPageMessage>
  );
}
