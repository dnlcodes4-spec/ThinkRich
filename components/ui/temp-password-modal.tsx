"use client";

import { Button } from "./button";
import { Modal, ModalActions } from "./modal";
import { TempPassword } from "./temp-password";

/**
 * A new temporary password. It is shown once and never stored, so Esc does not
 * close this: only Done does.
 */
export function TempPasswordModal({
  who,
  email,
  value,
  onDone,
}: {
  who: string;
  email?: string;
  value?: string;
  onDone: () => void;
}) {
  return (
    <Modal
      persistent
      onClose={onDone}
      title={`Temporary password for ${who}`}
      description="Shown once. Copy it now and give it to them."
    >
      {email ? (
        <p className="mt-4 text-sm text-muted">
          They sign in with <span className="font-semibold break-all text-foreground">{email}</span>
        </p>
      ) : null}
      <TempPassword value={value} className="mt-4" />
      <ModalActions>
        <Button onClick={onDone}>Done</Button>
      </ModalActions>
    </Modal>
  );
}
