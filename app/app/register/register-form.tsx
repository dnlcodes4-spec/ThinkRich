"use client";

import { useActionState, useState } from "react";
import { DateOfBirthInput } from "@/components/ui/date-of-birth-input";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { VinInput } from "@/components/ui/vin-input";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { registerMember, type RegisterState } from "./actions";
import { TempPassword } from "@/components/ui/temp-password";

const initial: RegisterState = { status: "idle" };

// In the order the form shows them: the error box lists them this way.
const FIELD_LABELS = {
  full_name: "Full name",
  phone: "Phone number",
  date_of_birth: "Date of birth",
  nin: "NIN",
  vin: "Voter's card number",
  gender: "Gender",
  bank_name: "Bank name",
  account_name: "Account name",
  account_number: "Account number",
  email: "Email",
};

export type RegisterFormProps = {
  /** Set only for the National Coordinator, who chooses the polling unit. */
  pollingUnitId: string | null;
  /** Leaders in that polling unit, offered so the member stays inside the chain. */
  leaders: { id: string; full_name: string }[] | null;
};

export function RegisterMemberForm(props: RegisterFormProps) {
  // Remount to fully reset the form + action state after a successful registration.
  const [instance, setInstance] = useState(0);
  return <Inner key={instance} onReset={() => setInstance((i) => i + 1)} {...props} />;
}

function Inner({ onReset, pollingUnitId, leaders }: RegisterFormProps & { onReset: () => void }) {
  const [state, action, pending] = useActionState(registerMember, initial);
  const fe = state.fieldErrors ?? {};
  // React 19 resets this uncontrolled `<form action>` once the action settles,
  // including on a validation error, which would otherwise blank every field.
  // Two mechanisms keep the registrar's input:
  //  - Text inputs are uncontrolled: the action echoes the submitted values back
  //    on an error and we feed them as each field's defaultValue, so the reset
  //    lands on what was typed, not "".
  //  - Selects ignore a changed defaultValue after mount and a reset returns them
  //    to their first default, so they are controlled here instead; their state
  //    rides through the reset the same way VinInput's does.
  const v = state.values;
  const [gender, setGender] = useState(v?.gender ?? "");
  const [registeredBy, setRegisteredBy] = useState(v?.registered_by ?? "");
  // Artifact form: on success it shows the persistent block above, so no toast.
  const error = state.status === "error" ? state.message : undefined;

  if (state.status === "success" && state.membershipNumber) {
    return (
      <div className="rounded-card border border-border bg-surface p-4 sm:p-6">
        <div className="text-center">
          <p className="text-sm text-muted">Voter registered. Membership number:</p>
          <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-foreground">
            {state.membershipNumber}
          </p>
        </div>

        {state.loginTempPassword ? (
          <div className="mt-6 border-t border-border pt-5">
            <p className="text-sm font-semibold text-foreground">Login created</p>
            <dl className="mt-3 grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-y-2 text-sm">
              <dt className="text-muted">Email</dt>
              <dd className="font-medium break-all">{state.loginEmail}</dd>
              <dt className="text-muted">Temp password</dt>
              <dd><TempPassword value={state.loginTempPassword} /></dd>
            </dl>
            <p className="mt-3 rounded-md bg-surface-muted p-3 text-xs text-muted">
              Give these to the voter. Ask them to change the password after their first sign-in.
              This password will not be shown again.
            </p>
          </div>
        ) : state.loginNote ? (
          <div className="mt-6 border-t border-border pt-5">
            <p className="text-sm text-muted">
              Voter saved, but their login was not created: {state.loginNote} You can provision it
              later from the voters list.
            </p>
          </div>
        ) : null}

        <Button className="mt-6" onClick={onReset}>
          Register another voter
        </Button>
      </div>
    );
  }

  return (
    <form action={action} noValidate className="flex flex-col gap-8">
      {pollingUnitId ? <input type="hidden" name="polling_unit_id" value={pollingUnitId} /> : null}

      {leaders ? (
        <fieldset className="min-w-0 border-0 p-0">
          <legend className="mb-1 text-sm font-semibold text-foreground">
            Assign to a leader <span className="font-normal text-muted">(optional)</span>
          </legend>
          <p className="mb-4 text-sm text-muted">
            {leaders.length > 0
              ? "The voter counts towards that leader's ten. Leave it unassigned to hold them yourself."
              : "No leader has been created in this polling unit yet, so you will hold this voter yourself."}
          </p>
          {leaders.length > 0 ? (
            <Select
              label="Leader"
              name="registered_by"
              value={registeredBy}
              onChange={(e) => setRegisteredBy(e.target.value)}
              error={fe.registered_by}
            >
              <option value="">No leader (I will hold this voter)</option>
              {leaders.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.full_name}
                </option>
              ))}
            </Select>
          ) : null}
        </fieldset>
      ) : null}

      <fieldset className="min-w-0 border-0 p-0">
        <legend className="mb-4 text-sm font-semibold text-foreground">Voter details</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label="Full name" name="full_name" autoComplete="name" required defaultValue={v?.full_name ?? ""} error={fe.full_name} />
          <Input
            label="Phone number"
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            defaultValue={v?.phone ?? ""}
            hint="Nigerian mobile, e.g. 0803 123 4567."
            error={fe.phone}
          />
          <DateOfBirthInput
            defaultValue={v?.date_of_birth ?? ""}
            hint="Must be 18 or older."
            error={fe.date_of_birth}
          />
          <Input label="NIN" name="nin" required defaultValue={v?.nin ?? ""} hint="National ID number" error={fe.nin} />
          <VinInput defaultValue={v?.vin ?? ""} error={fe.vin} />
          <Select
            label="Gender"
            name="gender"
            required
            value={gender}
            onChange={(e) => setGender(e.target.value)}
            error={fe.gender}
          >
            <option value="" disabled>
              Select&hellip;
            </option>
            <option value="male">Male</option>
            <option value="female">Female</option>
          </Select>
        </div>
      </fieldset>

      <fieldset className="min-w-0 border-0 p-0">
        <legend className="mb-1 text-sm font-semibold text-foreground">
          Bank details <span className="font-normal text-muted">(optional)</span>
        </legend>
        <p className="mb-4 text-sm text-muted">Used for voter rewards. You can add this later.</p>
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label="Bank name" name="bank_name" defaultValue={v?.bank_name ?? ""} error={fe.bank_name} />
          <Input label="Account name" name="account_name" defaultValue={v?.account_name ?? ""} error={fe.account_name} />
          <Input label="Account number" name="account_number" inputMode="numeric" defaultValue={v?.account_number ?? ""} error={fe.account_number} />
        </div>
      </fieldset>

      <fieldset className="min-w-0 border-0 p-0">
        <legend className="mb-1 text-sm font-semibold text-foreground">Login</legend>
        <p className="mb-4 text-sm text-muted">
          Their email creates their app login now. We show a temporary password once, for you to
          give them.
        </p>
        <Input
          label="Email"
          name="email"
          type="email"
          autoComplete="off"
          required
          defaultValue={v?.email ?? ""}
          error={fe.email}
        />
      </fieldset>

      <FormError message={error} errors={fe} labels={FIELD_LABELS} title="Could not register this voter" />

      <Button type="submit" loading={pending} className="sm:self-start">
        Register voter
      </Button>
    </form>
  );
}
