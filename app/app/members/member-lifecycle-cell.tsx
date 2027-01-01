"use client";

import { useState, useTransition } from "react";
import type { MemberStatus } from "@/components/ui/status-pill";
import { reactivateMember, deleteMember } from "./lifecycle-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal, ModalActions } from "@/components/ui/modal";

// Lifecycle actions for a FROZEN member on the roster: reactivate any time, or
// permanently delete once the retention window has elapsed. Delete opens
// a pop-up that asks for the full name. Reactivate/delete are plain
// form actions (they revalidate the roster on the server).
export function MemberLifecycleCell({
  id,
  name,
  status,
  retentionUntil,
}: {
  id: string;
  name: string;
  status: MemberStatus;
  retentionUntil: string | null;
}) {
  const [confirming, setConfirming] = useState(false);
  if (status !== "frozen") return null;

  const canDelete = retentionUntil ? new Date(retentionUntil) <= new Date() : false;
  const until = retentionUntil
    ? new Date(retentionUntil).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })
    : null;

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <form action={reactivateMember}>
        <input type="hidden" name="member_id" value={id} />
        <Button
          type="submit"
          variant="secondary"
          size="sm"
        >
          Reactivate
        </Button>
      </form>
      {canDelete ? (
        <Button
          type="button"
          onClick={() => setConfirming(true)}
          variant="destructive"
          size="sm"
        >
          Delete
        </Button>
      ) : (
        <span className="text-muted">Can be deleted from {until}</span>
      )}
      {confirming ? <DeleteModal id={id} name={name} onClose={() => setConfirming(false)} /> : null}
    </div>
  );
}

function DeleteModal({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startDelete] = useTransition();

  return (
    <Modal
      onClose={onClose}
      busy={pending}
      title={`Delete ${name} for good?`}
      description="Their details are erased. This cannot be undone."
    >
      {/* Asking for the name is a guard against slips. Who may delete, and when, is
          decided by the action and the database. */}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (typed.trim() !== name.trim()) {
            setError("The name you typed does not match. Nothing was deleted.");
            return;
          }
          const data = new FormData(e.currentTarget);
          startDelete(async () => {
            await deleteMember(data);
            onClose();
          });
        }}
        className="mt-5 flex flex-col gap-4"
      >
        <input type="hidden" name="member_id" value={id} />
        <Input
          label="Type their full name to confirm"
          name="confirm_name"
          autoComplete="off"
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setError(undefined);
          }}
          error={error}
        />
        <ModalActions apart={false}>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={pending}>
            Delete for good
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
