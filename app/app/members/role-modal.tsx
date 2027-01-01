"use client";

import { useState, useTransition, type ReactNode } from "react";
import { missingLevels, PLACE, type PlaceLevel, type Scope } from "@/app/app/admin/new-account/tiers";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Modal, ModalActions } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { roleLabel, type Role } from "@/lib/terms";
import { PlaceFields, usePlaces } from "./place-fields";
import { changeRole, type RoleChangeState } from "./role-actions";

/**
 * Change someone's role, from Team or from their own page (CR-0009 §3.3, T-046).
 *
 * A role further down needs an area the person may not have yet: an LGA
 * Coordinator who becomes a leader needs a ward and a polling unit. Those are
 * asked for here, one at a time. `options` only decides what the picker lists;
 * the control is the `profiles_update` policy behind `changeRole`.
 */
export function RoleModal({
  profileId,
  name,
  scope,
  options,
  description,
  hint,
  note,
  onClose,
}: {
  profileId: string;
  name: string;
  /** The area on their record now. */
  scope: Scope;
  /** What they can become, without the role they have. */
  options: Role[];
  description: ReactNode;
  hint?: string;
  /** True of any change, e.g. what happens to a state left without a coordinator. */
  note?: string;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [role, setRole] = useState<Role | "">("");
  const places = usePlaces(scope);
  const [problem, setProblem] = useState<RoleChangeState>();
  const [pending, start] = useTransition();

  const needed = role ? missingLevels(role, scope) : [];

  function pickRole(next: Role) {
    setRole(next);
    setProblem(undefined);
    places.loadFor(missingLevels(next, scope));
  }
  function pickPlace(level: PlaceLevel, id: string) {
    setProblem(undefined);
    places.pick(level, id, needed);
  }

  const wrong = problem?.fieldErrors;
  // Their area may have changed since the list loaded, so the box an error is
  // about may not be here. Then it is said above the buttons.
  const placed = !!wrong?.new_role || needed.some((l) => wrong?.[PLACE[l].column]);
  return (
    <Modal onClose={onClose} busy={pending} title={`Change ${name}'s role`} description={description}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          start(async () => {
            const result = await changeRole({ status: "idle" }, data);
            if (result.status !== "success") {
              setProblem(result);
              return;
            }
            toast(result.message ?? "Role changed.", "success");
            onClose();
          });
        }}
        className="mt-5 flex flex-col gap-4"
      >
        <input type="hidden" name="profile_id" value={profileId} />
        <Select
          label="New role"
          name="new_role"
          value={role}
          onChange={(e) => pickRole(e.target.value as Role)}
          error={wrong?.new_role}
          hint={needed.length ? undefined : hint}
        >
          <option value="" disabled>
            Choose a role
          </option>
          {options.map((r) => (
            <option key={r} value={r}>
              {roleLabel(r)}
            </option>
          ))}
        </Select>
        <PlaceFields places={places} needed={needed} errors={wrong} onPick={pickPlace} />
        {role === "member" ? (
          <p className="rounded-md bg-selected p-3 text-sm text-foreground">
            They stop leading and keep their own membership.
          </p>
        ) : null}
        {note ? <p className="text-sm text-muted">{note}</p> : null}
        {placed ? null : <FormError message={problem?.message} />}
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
