"use client";

import { useActionState, useState } from "react";
import { changeRole, type RoleChangeState } from "@/app/app/members/role-actions";
import { roleLabel, type Role } from "@/lib/terms";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Modal, ModalActions } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";

const initial: RoleChangeState = { status: "idle" };

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Props = { id: string; name: string; currentRole: Role; options: Role[] };

// Change someone's role (T-046 / T-049, CR-0009 §3.3). Opening it is a deliberate
// act, which suits a change that grants or removes authority.
export function ChangeRoleButton({ id, name, currentRole, options }: Props) {
  const [open, setOpen] = useState(false);
  const choices = options.filter((r) => r !== currentRole);
  if (choices.length === 0) return null;

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        Change role
      </Button>
      {open ? <RoleModal id={id} name={name} choices={choices} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function RoleModal({
  id,
  name,
  choices,
  onClose,
}: {
  id: string;
  name: string;
  choices: Role[];
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(changeRole, initial);
  // In state, because React resets the form after a refused change.
  const [role, setRole] = useState("");

  if (state.status === "success") {
    return (
      <Modal onClose={onClose} title="Role changed" description={state.message}>
        <ModalActions>
          <Button onClick={onClose}>Done</Button>
        </ModalActions>
      </Modal>
    );
  }

  return (
    <Modal onClose={onClose} busy={pending} title={`Change ${name}'s role`}>
      <form action={action} className="mt-5 flex flex-col gap-4">
        <input type="hidden" name="profile_id" value={id} />
        <Select
          label="New role"
          name="new_role"
          required
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="" disabled>
            Choose a role
          </option>
          {choices.map((r) => (
            <option key={r} value={r}>
              {sentence(roleLabel(r))}
            </option>
          ))}
        </Select>
        {/* Carries the database's own wording for a blocked demotion, which names
            how many members are still attached. */}
        <FormError message={state.status === "error" ? state.message : undefined} />
        <ModalActions apart={false}>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            Change role
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
