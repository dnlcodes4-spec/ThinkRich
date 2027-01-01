"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal, ModalActions } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { shortDate } from "@/lib/dates";
import { deleteMember, reactivateMember } from "./lifecycle-actions";

/** When a paused membership may be deleted. Null: the date could not be read. */
export type DeleteGate = { due: boolean; from: string } | null;

const form = (id: string) => {
  const data = new FormData();
  data.set("member_id", id);
  return data;
};

/** Starts a paused membership again, and says what happened either way. */
export function useReactivate(id: string, name: string) {
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const reactivate = () =>
    start(async () => {
      const result = await reactivateMember(form(id));
      toast(result.ok ? `${name} is active again.` : result.message, result.ok ? "success" : "error");
    });
  return { reactivate, pending };
}

/** Erases someone for good. Asking for the name is a guard against slips: who may
 *  delete, and when, is decided by the action and the database. */
export function DeleteModal({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  const { toast } = useToast();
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
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (typed.trim() !== name.trim()) {
            setError("The name you typed does not match. Nothing was deleted.");
            return;
          }
          startDelete(async () => {
            const result = await deleteMember(form(id));
            if (!result.ok) {
              setError(result.message);
              return;
            }
            toast(`${name} was deleted.`, "success");
            onClose();
          });
        }}
        className="mt-5 flex flex-col gap-4"
      >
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

/** On a paused voter's own page. */
export function PausedActions({ id, name, gate }: { id: string; name: string; gate: DeleteGate }) {
  const { reactivate, pending } = useReactivate(id, name);
  const [deleting, setDeleting] = useState(false);
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <Button variant="secondary" loading={pending} onClick={reactivate}>
        Reactivate
      </Button>
      {gate?.due ? (
        <Button variant="destructive" onClick={() => setDeleting(true)}>
          Delete for good
        </Button>
      ) : gate ? (
        <p className="text-sm text-muted">Can be deleted from {shortDate(gate.from)}</p>
      ) : null}
      {deleting ? <DeleteModal id={id} name={name} onClose={() => setDeleting(false)} /> : null}
    </div>
  );
}
