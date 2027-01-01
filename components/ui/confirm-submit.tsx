"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "./button";
import { Modal, ModalActions } from "./modal";

/**
 * Submit button for an action that takes effect at once and is easy to hit by
 * accident on a phone. The first press opens a question, the second submits the
 * form this sits in.
 */
export function ConfirmSubmit({
  label,
  about,
  question,
  detail,
  confirmLabel,
  destructive = false,
  loading = false,
}: {
  label: string;
  /** Who or what, for a screen reader when many rows have the same button. */
  about?: string;
  /** The title, e.g. "Reset Musa Ibrahim's password?" */
  question: string;
  /** What will happen, e.g. "Their current password stops working." */
  detail?: string;
  confirmLabel: string;
  /** Makes the first button red text. The one in the pop-up stays navy: this can be put right. */
  destructive?: boolean;
  loading?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const { pending } = useFormStatus();
  const busy = loading || pending;
  // Close once the action settles. Left open, a second press would run it again,
  // e.g. replacing the password that was just issued and copied.
  const [wasBusy, setWasBusy] = useState(busy);
  if (busy !== wasBusy) {
    setWasBusy(busy);
    if (!busy) setAsking(false);
  }

  return (
    <>
      <Button variant={destructive ? "destructive" : "secondary"} size="sm" onClick={() => setAsking(true)}>
        {label}
        {about ? <span className="sr-only"> for {about}</span> : null}
      </Button>
      {asking ? (
        <Modal onClose={() => setAsking(false)} title={question} description={detail} busy={busy}>
          <ModalActions>
            <Button variant="secondary" disabled={busy} onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              {confirmLabel}
            </Button>
          </ModalActions>
        </Modal>
      ) : null}
    </>
  );
}
