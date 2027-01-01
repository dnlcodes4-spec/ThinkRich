"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal, ModalActions } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/ui/form-error";
import { useActionFeedback } from "@/components/ui/use-action-feedback";
import { requestOptOut, cancelOptOut, type OptOutState } from "@/app/app/members/lifecycle-actions";

const initial: OptOutState = { status: "idle" };

export function MembershipStatusPanel({
  status,
  retentionUntil,
}: {
  status: "active" | "frozen" | "deleted";
  retentionUntil: string | null;
}) {
  if (status === "frozen") return <FrozenPanel retentionUntil={retentionUntil} />;
  if (status === "active") return <OptOutPanel />;
  return null;
}

function fmt(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("en-NG", { year: "numeric", month: "long", day: "numeric" });
}

function FrozenPanel({ retentionUntil }: { retentionUntil: string | null }) {
  const until = fmt(retentionUntil);
  return (
    <div className="rounded-card border border-warning/40 bg-warning-soft p-5">
      <p className="text-sm font-semibold text-foreground">Your membership is paused</p>
      <p className="mt-1 text-sm text-muted">
        You asked to opt out.{" "}
        {until ? (
          <>
            It will be <strong className="font-semibold text-foreground">permanently deleted</strong> after{" "}
            {until}, unless you reactivate before then.
          </>
        ) : (
          "It is scheduled for permanent deletion after the retention period."
        )}{" "}
        Changed your mind?
      </p>
      <form action={cancelOptOut} className="mt-4">
        <Button type="submit">Reactivate my membership</Button>
      </form>
    </div>
  );
}

function OptOutPanel() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="destructive" onClick={() => setOpen(true)}>
        Opt out of the movement
      </Button>
      {open ? <OptOutModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function OptOutModal({ onClose }: { onClose: () => void }) {
  const [state, action, pending] = useActionState(requestOptOut, initial);
  const [reason, setReason] = useState("");
  // On success the page shows the paused panel instead, so no toast is needed.
  const { error } = useActionFeedback(state, { artifact: true });

  return (
    <Modal
      onClose={onClose}
      busy={pending}
      title="Opt out of the movement?"
      description="Your membership is paused straight away. Later it is deleted for good and your details are erased. This page will show the date, and you can come back any time before it."
    >
      <form action={action} className="mt-5 flex flex-col gap-4">
        <Textarea
          label="Reason (optional)"
          name="reason"
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <FormError message={error} />
        <ModalActions apart={false}>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            Keep my membership
          </Button>
          <Button type="submit" variant="danger" loading={pending}>
            Pause my membership
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
