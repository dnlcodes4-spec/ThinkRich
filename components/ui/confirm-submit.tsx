"use client";

import { useState } from "react";
import { Button } from "./button";

/**
 * Submit button for an action that takes effect at once and is easy to hit by
 * accident on a phone. The first tap asks, the second submits the form it is in.
 */
export function ConfirmSubmit({
  label,
  question,
  confirmLabel,
  destructive = false,
  loading = false,
}: {
  label: string;
  /** Names the consequence, e.g. "Their current password stops working." */
  question: string;
  confirmLabel: string;
  destructive?: boolean;
  loading?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  // Close once the action settles. Left open, a second tap would run it again,
  // e.g. replacing the password that was just issued and copied.
  const [wasLoading, setWasLoading] = useState(loading);
  if (loading !== wasLoading) {
    setWasLoading(loading);
    if (!loading) setAsking(false);
  }
  const variant = destructive ? "destructive" : "secondary";

  if (!asking) {
    return (
      <Button key="ask" variant={variant} size="sm" onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  }

  return (
    <div role="group" aria-label={question} className="flex flex-col items-start gap-2">
      <p className="text-sm text-foreground">{question}</p>
      <div className="flex flex-wrap gap-2">
        <Button key="confirm" type="submit" variant={destructive ? "destructive" : "primary"} size="sm" loading={loading}>
          {confirmLabel}
        </Button>
        <Button variant="secondary" size="sm" disabled={loading} onClick={() => setAsking(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
