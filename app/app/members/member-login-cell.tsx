"use client";

import { useActionState } from "react";
import {
  addMemberEmailAction,
  provisionMemberLoginAction,
  resetMemberLoginPasswordAction,
  type ProvisionState,
} from "./provision-login";
import { Button } from "@/components/ui/button";
import { TempPassword } from "@/components/ui/temp-password";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";

const initial: ProvisionState = { status: "idle" };

// Per-row login control on the roster. For a member without a login (but with an
// email) it provisions one; for a member who already has a login it can reset the
// password. Either way the one-time temporary password is revealed inline (it is
// shown once and never stored, so a reset is the only way to recover a missed one).
export function MemberLoginCell({
  id,
  hasLogin,
  hasEmail,
}: {
  id: string;
  hasLogin: boolean;
  hasEmail: boolean;
}) {
  const [provState, provAction, provPending] = useActionState(provisionMemberLoginAction, initial);
  const [resetState, resetAction, resetPending] = useActionState(
    resetMemberLoginPasswordAction,
    initial,
  );
  const [emailState, emailAction, emailPending] = useActionState(addMemberEmailAction, initial);

  if (hasLogin) {
    if (resetState.status === "success") {
      return <IssuedPassword value={resetState.tempPassword} label="New temp password" />;
    }
    return (
      <form action={resetAction} className="flex flex-col items-start gap-1">
        <input type="hidden" name="member_id" value={id} />
        {/* The roster table has a Login column to label this; a card does not. */}
        <span className="hidden text-xs font-medium text-muted lg:inline">Enabled</span>
        <ConfirmSubmit
          label="Reset password"
          question="Reset? Their current password stops working."
          confirmLabel="Yes, reset"
          loading={resetPending}
        />
        {resetState.status === "error" && resetState.message ? (
          <span className="text-xs text-danger">{resetState.message}</span>
        ) : null}
      </form>
    );
  }

  if (provState.status === "success") {
    return <IssuedPassword value={provState.tempPassword} label="Temp password" />;
  }

  // A member registered before CR-0025 may have no email. Let a leader/admin add
  // one inline; the server action also provisions the login and returns the
  // one-time temp password.
  if (!hasEmail) {
    if (emailState.status === "success") {
      return emailState.tempPassword ? (
        <IssuedPassword value={emailState.tempPassword} label="Temp password" />
      ) : (
        <span className="text-xs text-muted">{emailState.message ?? "Email saved."}</span>
      );
    }
    return (
      <form action={emailAction} className="flex w-full flex-col items-start gap-1">
        <input type="hidden" name="member_id" value={id} />
        <span className="text-xs font-medium text-muted">No email</span>
        <span className="flex flex-wrap items-center gap-2">
          <input
            type="email"
            name="email"
            required
            aria-label="Voter email"
            placeholder="name@example.com"
            className="min-h-11 w-full rounded-md border border-border bg-surface px-3 text-base sm:w-56 lg:min-h-9 lg:w-44 lg:px-2 lg:text-xs text-foreground placeholder:text-muted focus:outline-2 focus:outline-offset-1 focus:outline-ring"
          />
          <Button type="submit" variant="secondary" size="sm" loading={emailPending}>
            Add & provision
          </Button>
        </span>
        {emailState.status === "error" && emailState.message ? (
          <span className="text-xs text-danger">{emailState.message}</span>
        ) : null}
      </form>
    );
  }

  return (
    <form action={provAction}>
      <input type="hidden" name="member_id" value={id} />
      <Button type="submit" variant="secondary" size="sm" loading={provPending}>
        Provision login
      </Button>
      {provState.status === "error" && provState.message ? (
        <p className="mt-1 text-xs text-danger">{provState.message}</p>
      ) : null}
    </form>
  );
}

function IssuedPassword({ value, label }: { value?: string; label: string }) {
  return (
    <div className="flex flex-col gap-1 text-xs">
      <span className="text-muted">{label}</span>
      <TempPassword value={value} />
      <span className="text-muted">Shown once. Give it to the member.</span>
    </div>
  );
}
