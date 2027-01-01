"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { PlaceFields, usePlaces } from "@/app/app/members/place-fields";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Modal, ModalActions } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { TempPassword } from "@/components/ui/temp-password";
import { VinInput } from "@/components/ui/vin-input";
import { roleLabel, type Role } from "@/lib/terms";
import { createAccount, type CreateAccountState } from "./actions";
import { AddPlace } from "./add-place";
import { missingLevels, PLACE, ROLE_LEVEL, type PlaceLevel, type Scope, type ScopeColumn } from "./tiers";

// In the order the form shows them: the error box lists them this way.
const FIELD_LABELS = {
  target_role: "Role",
  state_id: "State",
  lga_id: "LGA",
  ward_id: "Ward",
  polling_unit_id: "Polling unit",
  full_name: "Full name",
  phone: "Phone number",
  email: "Email",
  vin: "Voter's card number",
};

/**
 * Give app access: the role, the area it needs and the person's details, all on
 * one page (CR-0034). The password shows once, in a pop-up only its own buttons
 * close.
 */
export function NewAccountForm({
  roles,
  scope,
  area,
  canAddWard,
  canAddUnit,
}: {
  roles: Role[];
  /** The caller's own area. It is settled, so the form does not ask for it. */
  scope: Scope;
  /** The same area in words. */
  area: string | null;
  canAddWard: boolean;
  canAddUnit: boolean;
}) {
  const router = useRouter();
  const places = usePlaces(scope);
  // With one option and no area to ask for, there is nothing to choose.
  const [role, setRole] = useState<Role | "">(
    roles.length === 1 && missingLevels(roles[0], scope).length === 0 ? roles[0] : "",
  );
  const [problem, setProblem] = useState<CreateAccountState>();
  const [made, setMade] = useState<CreateAccountState & { name: string }>();
  const [adding, setAdding] = useState<"ward" | "polling_unit">();
  // A new number empties the person's details and keeps the role and area.
  const [person, setPerson] = useState(0);
  const [pending, start] = useTransition();
  const nameBox = useRef<HTMLInputElement>(null);

  const needed = role ? missingLevels(role, scope) : [];
  const wrong = problem?.fieldErrors;

  // After "Create another" the next thing to type is a name.
  useEffect(() => {
    if (person) nameBox.current?.focus();
  }, [person]);

  /** Takes back what was said about these boxes, now that they have changed. */
  function forget(names: string[]) {
    if (!problem) return;
    const fieldErrors = { ...problem.fieldErrors };
    const gone = names.map((n) => fieldErrors[n]).filter(Boolean);
    for (const n of names) delete fieldErrors[n];
    const message = problem.message
      ?.split("\n")
      .filter((line) => !gone.includes(line))
      .join("\n");
    setProblem(message && Object.keys(fieldErrors).length ? { ...problem, message, fieldErrors } : undefined);
  }
  const columns = (levels: PlaceLevel[]): ScopeColumn[] => levels.map((l) => PLACE[l].column);

  function pickRole(next: Role) {
    setRole(next);
    forget(["target_role", ...columns(["state", "lga", "ward", "polling_unit"])]);
    places.loadFor(missingLevels(next, scope));
  }
  function pickPlace(level: PlaceLevel, id: string) {
    forget(columns(needed.slice(needed.indexOf(level))));
    places.pick(level, id, needed);
  }

  const roleHint = !role
    ? undefined
    : ROLE_LEVEL[role] === null
      ? "They look after the whole country."
      : needed.length === 0 && area
        ? `For ${area}.`
        : undefined;
  const addingIn = adding ? places.insideOf(adding) : null;

  return (
    <>
      {/* post: pressed before the page is ready, a plain form would put the
          person's details in the address bar. */}
      <form
        method="post"
        noValidate
        className="flex max-w-3xl flex-col gap-8"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const name = String(data.get("full_name") ?? "").trim();
          setProblem(undefined);
          start(async () => {
            const result = await createAccount({ status: "idle" }, data).catch(
              (): CreateAccountState => ({
                status: "error",
                message: "We could not tell if the account was created. Look for them in Team before you try again.",
              }),
            );
            if (result.status === "success") setMade({ ...result, name });
            else setProblem(result);
          });
        }}
      >
        {(Object.keys(scope) as ScopeColumn[]).map((c) =>
          scope[c] ? <input key={c} type="hidden" name={c} value={scope[c]} /> : null,
        )}

        <fieldset className="min-w-0">
          <legend className="mb-4 text-lg font-semibold text-foreground">Their role</legend>
          <div className="grid items-start gap-x-6 gap-y-4 sm:grid-cols-2">
            <Select
              label="Role"
              name="target_role"
              value={role}
              onChange={(e) => pickRole(e.target.value as Role)}
              hint={roleHint}
              error={wrong?.target_role}
            >
              <option value="" disabled>
                Choose a role
              </option>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </Select>
            <PlaceFields
              places={places}
              needed={needed}
              errors={wrong}
              onPick={pickPlace}
              canAdd={(level) => (level === "ward" ? canAddWard : level === "polling_unit" && canAddUnit)}
              onAdd={(level) => setAdding(level as "ward" | "polling_unit")}
            />
          </div>
        </fieldset>

        <fieldset key={person} className="min-w-0">
          <legend className="mb-4 text-lg font-semibold text-foreground">Their details</legend>
          <div className="grid items-start gap-x-6 gap-y-4 sm:grid-cols-2">
            <Input ref={nameBox} label="Full name" name="full_name" autoComplete="off" required error={wrong?.full_name} />
            <Input
              label="Phone number"
              name="phone"
              type="tel"
              autoComplete="off"
              required
              hint="Nigerian mobile, like 0803 123 4567."
              error={wrong?.phone}
            />
            <Input
              label="Email"
              name="email"
              type="email"
              autoComplete="off"
              required
              hint="They sign in with this."
              error={wrong?.email}
            />
            <VinInput theirs error={wrong?.vin} />
          </div>
        </fieldset>

        <FormError
          message={problem?.message}
          title={problem ? "The account was not created" : undefined}
          errors={wrong}
          labels={FIELD_LABELS}
        />
        <Button type="submit" loading={pending} className="sm:self-start">
          Create account
        </Button>
      </form>

      {adding && addingIn ? (
        <AddPlace
          level={adding}
          inside={addingIn}
          onRefused={() => places.reload(adding)}
          onClose={() => setAdding(undefined)}
          onAdded={(place) => {
            places.include(adding, place);
            pickPlace(adding, place.id);
            setAdding(undefined);
          }}
        />
      ) : null}

      {made ? (
        <Modal
          persistent
          onClose={() => setMade(undefined)}
          title={`${made.name} has an account`}
          description="Copy the password now and give it to them. It is shown once."
        >
          <dl className="mt-4 flex flex-col gap-3 text-base">
            <div>
              <dt className="text-sm text-muted">Role</dt>
              <dd className="font-semibold">{roleLabel(made.role as Role)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Sign-in email</dt>
              <dd className="font-semibold break-all">{made.email}</dd>
            </div>
            <div>
              <dt className="mb-1 text-sm text-muted">Temporary password</dt>
              <dd>
                <TempPassword value={made.tempPassword} />
              </dd>
            </div>
          </dl>
          <ModalActions>
            <Button
              variant="secondary"
              onClick={() => {
                setMade(undefined);
                setPerson((n) => n + 1);
              }}
            >
              Create another
            </Button>
            <Button onClick={() => router.push(`/app/admin/team?level=${made.role}`)}>Done</Button>
          </ModalActions>
        </Modal>
      ) : null}
    </>
  );
}
