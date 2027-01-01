"use client";

import { useActionState, useEffect, useEffectEvent, useState } from "react";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Modal, ModalActions } from "@/components/ui/modal";
import { useActionFeedback } from "@/components/ui/use-action-feedback";
import { changeRole, type RoleChangeState } from "@/app/app/members/role-actions";
import { roleLabel, type Role } from "@/lib/terms";

const initial: RoleChangeState = { status: "idle" };

type Props = {
  profileId: string;
  name: string;
  currentRole: Role;
  options: Role[];
};

// Promote a voter from their own record (CR-0009 §3.3, T-046).
//
// The Team page can only reach people who already hold a role above Member, so
// before this an ordinary member had no way in: the action and the policy both
// allowed the upgrade, but nothing offered it. The authorization is still the
// `profiles_update` policy behind `changeRole`; `options` only decides what the
// picker lists.
export function MemberRole(props: Props) {
  const [open, setOpen] = useState(false);
  if (props.options.every((r) => r === props.currentRole)) return null;
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Change role
      </Button>
      {open ? <RoleModal {...props} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function RoleModal({ profileId, name, currentRole, options, onClose }: Props & { onClose: () => void }) {
  const [state, action, pending] = useActionState(changeRole, initial);
  const [role, setRole] = useState("");
  const { error } = useActionFeedback(state);
  const done = useEffectEvent(onClose);
  useEffect(() => {
    if (state.status === "success") done();
  }, [state]);

  return (
    <Modal
      onClose={onClose}
      busy={pending}
      title={`Change ${name}'s role`}
      description={`Their role now is ${roleLabel(currentRole)}. They keep their membership number and card, and sign in as before.`}
    >
      <form action={action} noValidate className="mt-5 flex flex-col gap-4">
        <input type="hidden" name="profile_id" value={profileId} />
        <Select
          label="New role"
          name="new_role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          error={error}
          hint="A role covers the area already on their record."
        >
          <option value="" disabled>
            Choose a role
          </option>
          {options
            .filter((r) => r !== currentRole)
            .map((r) => (
              <option key={r} value={r}>
                {roleLabel(r)}
              </option>
            ))}
        </Select>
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
