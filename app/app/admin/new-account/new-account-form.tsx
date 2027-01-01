"use client";

import { useActionState, useState } from "react";
import { Input } from "@/components/ui/input";
import { VinInput } from "@/components/ui/vin-input";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { createAccount, type CreateAccountState } from "./actions";
import { TempPassword } from "@/components/ui/temp-password";

const initial: CreateAccountState = { status: "idle" };

// In the order the form shows them: the error box lists them this way.
const FIELD_LABELS = {
  full_name: "Full name",
  email: "Email",
  phone: "Phone number",
  vin: "Voter's card number",
};

type Scope = {
  state_id?: string;
  lga_id?: string;
  ward_id?: string;
  polling_unit_id?: string;
};

type Props = { targetRole: string; targetRoleLabel: string; scope: Scope };

export function NewAccountForm(props: Props) {
  const [instance, setInstance] = useState(0);
  return <Inner key={instance} onReset={() => setInstance((i) => i + 1)} {...props} />;
}

function Inner({ onReset, targetRole, targetRoleLabel, scope }: Props & { onReset: () => void }) {
  const [state, action, pending] = useActionState(createAccount, initial);
  const fe = state.fieldErrors ?? {};

  if (state.status === "success") {
    return (
      <div className="rounded-card border border-border bg-surface p-4 sm:p-6">
        <p className="text-sm font-semibold text-foreground">Account created</p>
        <dl className="mt-4 grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-y-2 text-sm">
          <dt className="text-muted">Role</dt>
          <dd className="font-medium capitalize">{state.role?.replace(/_/g, " ")}</dd>
          <dt className="text-muted">Email</dt>
          <dd className="font-medium break-all">{state.email}</dd>
          <dt className="text-muted">Temp password</dt>
          <dd><TempPassword value={state.tempPassword} /></dd>
        </dl>
        <p className="mt-4 rounded-md bg-surface-muted p-3 text-xs text-muted">
          Share these credentials with the new user. Ask them to change the password after their
          first sign-in. This password will not be shown again.
        </p>
        <Button className="mt-5" onClick={onReset}>
          Create another
        </Button>
      </div>
    );
  }

  return (
    <form action={action} noValidate className="flex flex-col gap-5">
      <input type="hidden" name="target_role" value={targetRole} />
      {scope.state_id ? <input type="hidden" name="state_id" value={scope.state_id} /> : null}
      {scope.lga_id ? <input type="hidden" name="lga_id" value={scope.lga_id} /> : null}
      {scope.ward_id ? <input type="hidden" name="ward_id" value={scope.ward_id} /> : null}
      {scope.polling_unit_id ? <input type="hidden" name="polling_unit_id" value={scope.polling_unit_id} /> : null}

      <p className="text-sm text-muted">
        The details below belong to the <span className="capitalize text-foreground">{targetRoleLabel}</span> you&apos;re
        creating, not to you.
      </p>

      <Input label="Full name" name="full_name" autoComplete="name" required error={fe.full_name} />
      <Input label="Email" name="email" type="email" autoComplete="off" required error={fe.email} />
      <Input
        label="Phone number"
        name="phone"
        type="tel"
        autoComplete="tel"
        required
        hint="Nigerian mobile, e.g. 0803 123 4567."
        error={fe.phone}
      />
      <VinInput label="Their voter's card number (VIN)" error={fe.vin} />

      {fe.geo ? <p className="text-sm text-danger">{fe.geo}</p> : null}

      <FormError
        message={state.status === "error" ? state.message : undefined}
        errors={fe}
        labels={FIELD_LABELS}
      />

      <Button type="submit" loading={pending} className="capitalize sm:self-start">
        Create {targetRoleLabel} account
      </Button>
    </form>
  );
}
