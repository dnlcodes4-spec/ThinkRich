"use client";

import { useActionState, useEffect, useEffectEvent, useState } from "react";
import { erasePerson, type EraseState } from "./actions";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Modal, ModalActions } from "@/components/ui/modal";

const initial: EraseState = { status: "idle" };

// Per-result erase control. It opens a pop-up that asks for the full name,
// because this is irreversible (it hard-deletes the whole person).
export function ErasePersonButton({ memberId, name }: { memberId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [erased, setErased] = useState<string>();

  if (erased) return <p className="text-sm font-semibold text-success">{erased}</p>;

  return (
    <>
      <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
        Erase completely
      </Button>
      {open ? (
        <EraseModal memberId={memberId} name={name} onClose={() => setOpen(false)} onErased={setErased} />
      ) : null}
    </>
  );
}

function EraseModal({
  memberId,
  name,
  onClose,
  onErased,
}: {
  memberId: string;
  name: string;
  onClose: () => void;
  onErased: (message: string) => void;
}) {
  const [state, action, pending] = useActionState(erasePerson, initial);
  const [typed, setTyped] = useState("");
  const report = useEffectEvent(onErased);
  useEffect(() => {
    if (state.status === "success") report(state.message ?? `Erased ${name}.`);
  }, [state, name]);

  const error = state.status === "error" ? state.message : undefined;
  // Only the name problem belongs under the box; anything else is about the person.
  const nameError = error?.includes("does not match") ? error : undefined;

  return (
    <Modal onClose={onClose} busy={pending} title={`Erase ${name} for good?`}>
      <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-base text-muted">
        <li>Every record of them is removed.</li>
        <li>A recovery copy is kept for 30 days. After that, it cannot be undone.</li>
      </ul>
      <form action={action} noValidate className="mt-5 flex flex-col gap-4">
        <input type="hidden" name="member_id" value={memberId} />
        <input type="hidden" name="expected" value={name} />
        <Input
          label="Type their full name to confirm"
          name="confirm"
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
            Erase permanently
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
