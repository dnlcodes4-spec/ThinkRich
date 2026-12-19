"use client";

import { useActionState } from "react";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { changeRole, type RoleChangeState } from "@/app/app/members/role-actions";
import { roleLabel, type Role } from "@/lib/terms";

const initial: RoleChangeState = { status: "idle" };

// Promote a voter from their own record (CR-0009 §3.3, T-046).
//
// The Team page can only reach people who already hold a role above Member, so
// before this an ordinary member had no way in: the action and the policy both
// allowed the upgrade, but nothing offered it. The authorization is still the
// `profiles_update` policy behind `changeRole`; `options` only decides what the
// picker lists.
export function MemberRole({
  profileId,
  name,
  currentRole,
  options,
}: {
  profileId: string;
  name: string;
  currentRole: Role;
  options: Role[];
}) {
  const [state, action, pending] = useActionState(changeRole, initial);
  const choices = options.filter((r) => r !== currentRole);
  if (choices.length === 0) return null;

  const isMember = currentRole === "member";

  return (
    <details className="mt-4 rounded-card border border-border bg-surface-muted p-4">
      <summary className="-m-4 cursor-pointer p-4 text-sm font-semibold text-foreground">
        {isMember ? "Promote this voter" : "Change their role"}
      </summary>
      {state.status === "success" ? (
        <p className="mt-4 text-sm font-medium text-success">{state.message}</p>
      ) : (
        <form action={action} className="mt-4 grid gap-4 sm:max-w-md">
          <input type="hidden" name="profile_id" value={profileId} />
          <Select label="New role" name="new_role" defaultValue="" required>
            <option value="" disabled>
              Choose a role
            </option>
            {choices.map((r) => (
              <option key={r} value={r}>
                {roleLabel(r)}
              </option>
            ))}
          </Select>
          <p className="text-xs text-muted">
            {name} keeps their membership number and card, and signs in as before. Their area
            carries over, so a role needs the full area on record down to the level it covers.
          </p>
          {state.status === "error" ? <FormError message={state.message} /> : null}
          <div>
            <Button type="submit" variant="secondary" loading={pending}>
              {isMember ? "Promote" : "Change role"}
            </Button>
          </div>
        </form>
      )}
    </details>
  );
}
