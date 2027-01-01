"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { StatusPill, type MemberStatus } from "@/components/ui/status-pill";
import { MemberLoginCell } from "./member-login-cell";
import { MemberLifecycleCell } from "./member-lifecycle-cell";
import { Button } from "@/components/ui/button";
import { bulkNotify, type BulkNotifyState } from "./bulk-actions";

export type BulkRow = {
  id: string;
  membership_number: string;
  full_name: string;
  status: MemberStatus;
  created_at: string;
  email: string | null;
  user_id: string | null;
};

const initial: BulkNotifyState = { status: "idle" };

// The roster with multi-select and a bulk message bar (CR-0031). Selection lives
// in client state (plain checkboxes), NOT a form, so the per-row login/lifecycle
// forms are never nested inside it. The bulk bar is its own form that posts the
// selected ids. Authorization is re-checked server-side under the caller's RLS.
export function BulkRoster({
  rows,
  retention,
}: {
  rows: BulkRow[];
  retention: Record<string, string>;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [state, action, pending] = useActionState(bulkNotify, initial);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allShownSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggleAll = () =>
    setSelected(allShownSelected ? new Set() : new Set(rows.map((r) => r.id)));

  // Clear the selection once a send succeeds.
  if (state.status === "success" && selected.size > 0) setSelected(new Set());

  const hasFrozen = rows.some((r) => r.status === "frozen");
  const registered = (iso: string) =>
    new Date(iso).toLocaleDateString("en-NG", { year: "numeric", month: "short", day: "numeric" });

  return (
    <div className="mt-8">
      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-card border border-border lg:block">
        <table className="w-full text-sm">
          <caption className="sr-only">Registered voters in your scope</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-muted">
              <th className="w-10 px-3 py-2">
                <input
                  type="checkbox"
                  checked={allShownSelected}
                  onChange={toggleAll}
                  aria-label="Select all on this page"
                  className="size-4 accent-primary"
                />
              </th>
              <th className="px-3 py-2">Voter</th>
              <th className="px-3 py-2">Number</th>
              <th className="px-3 py-2">Registered</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Login</th>
              {hasFrozen ? <th className="px-3 py-2">Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0">
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={selected.has(r.id)}
                    onChange={() => toggle(r.id)}
                    aria-label={`Select ${r.full_name}`}
                    className="size-4 accent-primary"
                  />
                </td>
                <td className="px-3 py-2">
                  <Link href={`/app/members/${r.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
                    {r.full_name}
                  </Link>
                </td>
                <td className="px-3 py-2 font-mono">{r.membership_number}</td>
                <td className="px-3 py-2">{registered(r.created_at)}</td>
                <td className="px-3 py-2"><StatusPill status={r.status} /></td>
                <td className="px-3 py-2"><MemberLoginCell id={r.id} hasLogin={!!r.user_id} hasEmail={!!r.email} /></td>
                {hasFrozen ? (
                  <td className="px-3 py-2">
                    {r.status === "frozen" ? (
                      <MemberLifecycleCell id={r.id} status={r.status} retentionUntil={retention[r.id] ?? null} />
                    ) : null}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <ul className="flex flex-col gap-3 lg:hidden">
        {rows.map((r) => (
          <li key={r.id} className="rounded-card border border-border bg-surface p-4">
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={selected.has(r.id)}
                onChange={() => toggle(r.id)}
                aria-label={`Select ${r.full_name}`}
                className="mt-1 size-4 accent-primary"
              />
              <div className="min-w-0 flex-1">
                <Link href={`/app/members/${r.id}`} className="font-semibold text-foreground underline-offset-4 hover:underline">
                  {r.full_name}
                </Link>
                <p className="font-mono text-xs text-muted">{r.membership_number}</p>
                <p className="mt-1 text-xs text-muted">Registered {registered(r.created_at)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusPill status={r.status} />
                  {r.status === "frozen" ? (
                    <MemberLifecycleCell id={r.id} status={r.status} retentionUntil={retention[r.id] ?? null} />
                  ) : (
                    <MemberLoginCell id={r.id} hasLogin={!!r.user_id} hasEmail={!!r.email} />
                  )}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Bulk bar: its own form, posts the selected ids. Not nested with row forms. */}
      {selected.size > 0 ? (
        <form
          action={action}
          className="sticky bottom-20 lg:bottom-4 mt-4 flex flex-col gap-2 rounded-card border border-primary/40 bg-surface p-4 shadow-lg"
        >
          <input type="hidden" name="ids" value={[...selected].join(",")} />
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-foreground">{selected.size} selected</span>
            <button type="button" onClick={() => setSelected(new Set())} className="text-xs font-semibold text-muted hover:text-foreground">
              Clear
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex min-w-0 flex-1 basis-56 flex-col gap-1.5">
              <span className="text-sm font-semibold text-foreground">Message</span>
              <input
                name="message"
                maxLength={500}
                placeholder="A short message to the selected voters"
                className="min-h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-foreground placeholder:text-muted focus:outline-2 focus:outline-offset-1 focus:outline-ring"
              />
            </label>
            <Button type="submit" loading={pending}>
              Send to {selected.size}
            </Button>
          </div>
          {state.status === "error" ? <p className="text-xs text-danger">{state.message}</p> : null}
        </form>
      ) : null}

      {state.status === "success" ? (
        <p className="mt-4 rounded-md border border-success/30 bg-success-soft px-3 py-2 text-sm font-semibold text-success">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
