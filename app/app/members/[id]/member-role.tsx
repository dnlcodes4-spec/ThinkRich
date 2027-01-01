"use client";

import { useState } from "react";
import { leavingNote, type Scope } from "@/app/app/admin/new-account/tiers";
import { RoleModal } from "@/app/app/members/role-modal";
import { Button } from "@/components/ui/button";
import { roleLabel, type Role } from "@/lib/terms";

// Promote a voter from their own record (CR-0009 §3.3, T-046).
//
// The Team page can only reach people who already hold a role above Member, so
// before this an ordinary member had no way in: the action and the policy both
// allowed the upgrade, but nothing offered it.
export function MemberRole({
  profileId,
  name,
  currentRole,
  scope,
  options,
}: {
  profileId: string;
  name: string;
  currentRole: Role;
  scope: Scope;
  options: Role[];
}) {
  const [open, setOpen] = useState(false);
  const choices = options.filter((r) => r !== currentRole);
  if (choices.length === 0) return null;
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Change role
      </Button>
      {open ? (
        <RoleModal
          profileId={profileId}
          name={name}
          scope={scope}
          options={choices}
          description={`Their role now is ${roleLabel(currentRole)}. They keep their membership number and card, and sign in as before.`}
          hint="A role covers the area already on their record."
          note={leavingNote(currentRole)}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
