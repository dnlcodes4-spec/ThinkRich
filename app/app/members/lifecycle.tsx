"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { DeleteModal as ConfirmDelete } from "@/components/ui/delete-modal";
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

/** Erases a voter for good. */
export function DeleteModal({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  return (
    <ConfirmDelete
      name={name}
      title={`Delete ${name} for good?`}
      description="Their details are erased. This cannot be undone."
      remove={() => deleteMember(form(id))}
      done={`${name} was deleted.`}
      onClose={onClose}
    />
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
