"use client";

import { useActionState } from "react";
import { addMemberEmailAction, type ProvisionState } from "../provision-login";
import { Button } from "@/components/ui/button";
import { TempPassword } from "@/components/ui/temp-password";

const initial: ProvisionState = { status: "idle" };

// Inline "add a missing email" for the member detail page (CR-0025). Only rendered
// when the member has no email yet; the action also provisions their login and
// returns the one-time temporary password.
export function AddMemberEmail({ memberId }: { memberId: string }) {
  const [state, action, pending] = useActionState(addMemberEmailAction, initial);

  if (state.status === "success") {
    return (
      <div className="mt-1 text-sm">
        <p className="font-medium text-foreground break-all">{state.email}</p>
        {state.tempPassword ? (
          <div className="mt-2 flex flex-col gap-1 text-xs text-muted">
            <span>Login created. Temp password:</span>
            <TempPassword value={state.tempPassword} />
            <span>Shown once. Give it to the member.</span>
          </div>
        ) : (
          <p className="mt-1 text-xs text-muted">{state.message ?? "Email saved."}</p>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="mt-1 flex flex-col items-start gap-1.5">
      <input type="hidden" name="member_id" value={memberId} />
      <span className="flex flex-wrap items-center gap-1.5">
        <input
          type="email"
          name="email"
          required
          aria-label="Voter email"
          placeholder="name@example.com"
          className="min-h-11 w-56 rounded-md border border-border bg-surface px-3 text-base lg:min-h-9 lg:text-sm text-foreground placeholder:text-muted focus:outline-2 focus:outline-offset-1 focus:outline-ring"
        />
        <Button type="submit" variant="secondary" size="sm" loading={pending}>
          Add & provision login
        </Button>
      </span>
      {state.status === "error" && state.message ? (
        <span className="text-xs text-danger">{state.message}</span>
      ) : null}
    </form>
  );
}
