"use client";

import { useActionState, useEffect, useEffectEvent, useState } from "react";
import Link from "next/link";
import { StatusPill, type MemberStatus } from "@/components/ui/status-pill";
import { MemberLoginCell } from "./member-login-cell";
import { MemberLifecycleCell } from "./member-lifecycle-cell";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/app-shell/icons";
import { Modal, ModalActions } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/components/ui/use-action-feedback";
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
// forms are never nested inside it. The pop-up holds its own form that posts the
// selected ids. Authorization is re-checked server-side under the caller's RLS.
export function BulkRoster({
  rows,
  retention,
}: {
  rows: BulkRow[];
  retention: Record<string, string>;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [writing, setWriting] = useState(false);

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
                <td className="px-3 py-2"><MemberLoginCell id={r.id} name={r.full_name} hasLogin={!!r.user_id} hasEmail={!!r.email} /></td>
                {hasFrozen ? (
                  <td className="px-3 py-2">
                    {r.status === "frozen" ? (
                      <MemberLifecycleCell id={r.id} name={r.full_name} status={r.status} retentionUntil={retention[r.id] ?? null} />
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
                    <MemberLifecycleCell id={r.id} name={r.full_name} status={r.status} retentionUntil={retention[r.id] ?? null} />
                  ) : (
                    <MemberLoginCell id={r.id} name={r.full_name} hasLogin={!!r.user_id} hasEmail={!!r.email} />
                  )}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {selected.size > 0 ? (
        <div className="sticky bottom-20 mt-4 flex items-center gap-2 rounded-card border border-border-strong bg-surface p-2 pl-4 shadow-xl lg:bottom-4">
          <span className="mr-auto text-base font-semibold text-foreground">{selected.size} selected</span>
          <Button variant="secondary" size="sm" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
          <Button size="sm" onClick={() => setWriting(true)}>Message them</Button>
        </div>
      ) : null}

      {writing ? (
        <MessageModal
          people={rows.filter((r) => selected.has(r.id))}
          onClose={() => setWriting(false)}
          onSent={() => {
            setWriting(false);
            setSelected(new Set());
          }}
        />
      ) : null}
    </div>
  );
}

const MAX = 500;
const voters = (n: number) => `${n} voter${n === 1 ? "" : "s"}`;

function MessageModal({
  people,
  onClose,
  onSent,
}: {
  people: BulkRow[];
  onClose: () => void;
  onSent: () => void;
}) {
  const [state, action, pending] = useActionState(bulkNotify, initial);
  const [message, setMessage] = useState("");
  const { error } = useActionFeedback(state);
  const sent = useEffectEvent(onSent);
  useEffect(() => {
    if (state.status === "success") sent();
  }, [state]);

  const reach = people.filter((p) => p.user_id).length;
  const missed = people.length - reach;

  return (
    <Modal wide onClose={onClose} busy={pending} title={`Message ${voters(people.length)}`}>
      <form action={action} noValidate className="mt-5 flex flex-col gap-4">
        <input type="hidden" name="ids" value={people.map((p) => p.id).join(",")} />
        <Textarea
          label="Message"
          name="message"
          rows={4}
          maxLength={MAX}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          hint={`${message.length} of ${MAX} characters`}
          error={error}
        />
        {missed > 0 ? (
          <p className="flex items-start gap-3 rounded-md bg-selected p-3 text-sm text-foreground">
            <Icon name="bell" className="size-5 shrink-0 text-primary" />
            {people.length === 1
              ? "This voter has no app login, so the message cannot reach them."
              : `${missed} of ${voters(people.length)} ${missed === 1 ? "has" : "have"} no app login, so the message cannot reach them.`}
          </p>
        ) : null}
        <ModalActions apart={false}>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending} disabled={reach === 0}>
            {reach === 0 ? "No one to send to" : `Send to ${voters(reach)}`}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
