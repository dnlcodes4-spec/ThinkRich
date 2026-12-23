"use client";

import { useActionState } from "react";
import { lookupPeople, type LookupState } from "./actions";
import { ErasePersonButton } from "./erase-person-button";
import { Button } from "@/components/ui/button";

const initial: LookupState = { status: "idle" };

const BY_OPTIONS = [
  { value: "name", label: "Name" },
  { value: "number", label: "Membership number" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "nin", label: "NIN" },
  { value: "vin", label: "Voter's card (VIN)" },
];

const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  frozen: "Paused",
  deleted: "Removed",
};

export function PersonLookup() {
  const [state, action, pending] = useActionState(lookupPeople, initial);

  return (
    <div className="mt-8 flex flex-col gap-6">
      {/* POST form: a NIN/VIN/email/phone is submitted in the body, never the URL. */}
      <form action={action} className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 basis-40 flex-col gap-1.5">
          <span className="text-sm font-semibold text-foreground">Search by</span>
          <select
            name="by"
            defaultValue="name"
            className="min-h-11 w-full rounded-sm border border-border bg-surface px-3 text-base text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-ring"
          >
            {BY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-[2] basis-56 flex-col gap-1.5">
          <span className="text-sm font-semibold text-foreground">Value</span>
          <input
            name="q"
            autoComplete="off"
            placeholder="Who are you looking for?"
            className="min-h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-foreground placeholder:text-muted focus:outline-2 focus:outline-offset-1 focus:outline-ring"
          />
        </label>
        <Button type="submit" loading={pending}>
          Search
        </Button>
      </form>

      {state.status === "error" ? <p className="text-sm text-danger">{state.message}</p> : null}

      {state.results ? (
        state.results.length === 0 ? (
          <p className="text-sm text-muted">No one matches that.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {state.results.map((r) => (
              <li key={r.id} className="rounded-card border border-border bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{r.full_name}</p>
                    <p className="font-mono text-xs text-muted">{r.membership_number}</p>
                    <p className="mt-1 text-xs text-muted">
                      {STATUS_LABEL[r.status] ?? r.status}
                      {r.has_login ? " · has a login" : ""}
                      {r.email ? ` · ${r.email}` : ""}
                      {r.phone ? ` · ${r.phone}` : ""}
                    </p>
                  </div>
                  <ErasePersonButton memberId={r.id} name={r.full_name} />
                </div>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}
