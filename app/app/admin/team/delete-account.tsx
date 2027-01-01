"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Modal, ModalActions } from "@/components/ui/modal";
import { deleteAdminAccount, type DeleteAccountState } from "./actions";

const initial: DeleteAccountState = { status: "idle" };

/**
 * Permanent delete, kept behind a deliberate step. Pausing is the everyday
 * action; this one names the consequence and requires typing the person's name,
 * so it cannot be hit by accident from a row of buttons.
 */
export function DeleteAccountButton({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
        Delete
      </Button>
      {open ? <DeleteModal id={id} name={name} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function DeleteModal({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  const [state, action, pending] = useActionState(deleteAdminAccount, initial);
  const [typed, setTyped] = useState("");
  const error = state.status === "error" ? state.message : undefined;
  // Only the name problem belongs under the box; anything else is about the person.
  const nameError = error?.includes("does not match") ? error : undefined;

  return (
    <Modal
      onClose={onClose}
      busy={pending}
      title={`Delete ${name}'s account for good?`}
      description="Their account and sign-in are removed, and this cannot be undone. What they did stays on record. If they still have voters, move those first."
    >
      <form action={action} noValidate className="mt-5 flex flex-col gap-4">
        <input type="hidden" name="profile_id" value={id} />
        <Input
          label="Type their full name to confirm"
          name="confirm_name"
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          error={nameError}
        />
        {nameError ? null : <FormError message={error} />}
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
