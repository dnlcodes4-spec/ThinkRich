"use client";

import { useActionState, useEffect, useEffectEvent, useState, type ReactNode } from "react";
import Link from "next/link";
import { StatusPill, type MemberStatus } from "@/components/ui/status-pill";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/app-shell/icons";
import { Modal, ModalActions } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/components/ui/use-action-feedback";
import { cn } from "@/lib/cn";
import { shortDate } from "@/lib/dates";
import { counted } from "@/lib/home";
import { bulkNotify, type BulkNotifyState } from "./bulk-actions";
import type { DeleteGate } from "./lifecycle";
import { MemberLoginCell } from "./member-login-cell";
import { RowActions } from "./row-actions";

export type BulkRow = {
  id: string;
  membership_number: string;
  full_name: string;
  status: MemberStatus;
  created_at: string;
  email: string | null;
  user_id: string | null;
  /** "Oregun, Ikeja". Left out for a leader, whose voters share one place. */
  place?: string;
  /** Paused voters only. */
  gate?: DeleteGate;
};

const initial: BulkNotifyState = { status: "idle" };
const th = "px-3 py-3 text-left text-xs font-semibold text-muted";
const td = "px-3 py-2";

/** What a phone says instead of the login column. Nothing when all is well. */
function loginNote(r: BulkRow): string | null {
  if (r.user_id || r.status === "deleted") return null;
  return r.email ? "No app login yet" : "No email, so no app login";
}

// The list with multi-select and a message bar (CR-0031). What is ticked lives in
// client state, NOT a form, so the forms inside a row are never nested in one.
// The pop-up holds its own form that posts the chosen ids. Authorization is
// re-checked server-side under the caller's RLS.
export function BulkRoster({
  rows,
  noun = "voter",
  filterButton,
  empty,
}: {
  rows: BulkRow[];
  noun?: "voter" | "member";
  /** Sits beside Select on a phone. */
  filterButton?: ReactNode;
  /** Shown in place of the list when there are no rows. */
  empty?: ReactNode;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Phones show the boxes only after Select is pressed.
  const [selecting, setSelecting] = useState(false);
  const [writing, setWriting] = useState(false);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  // Only what is on screen counts: nobody is messaged who cannot be seen here.
  const picked = rows.filter((r) => selected.has(r.id));
  const all = rows.length > 0 && picked.length === rows.length;
  const clear = () => setSelected(new Set());

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-3 *:flex-1 lg:hidden">
        {filterButton}
        {rows.length > 0 ? (
          <Button
            variant="secondary"
            onClick={() => {
              setSelecting((v) => !v);
              clear();
            }}
          >
            {selecting ? "Done" : "Select"}
          </Button>
        ) : null}
      </div>

      {rows.length === 0 ? (
        empty
      ) : (
        <>
          <div className="rounded-card border border-border max-lg:hidden">
            <table className="w-full text-sm">
              <caption className="sr-only">Registered {noun}s</caption>
              <thead>
                <tr className="border-b border-border-strong bg-surface-muted">
                  <th scope="col" className="w-12 rounded-tl-card py-3 pl-4 text-left">
                    <input
                      type="checkbox"
                      checked={all}
                      ref={(box) => {
                        if (box) box.indeterminate = picked.length > 0 && !all;
                      }}
                      onChange={() => setSelected(all ? new Set() : new Set(rows.map((r) => r.id)))}
                      aria-label="Select everyone shown"
                      className="block size-4.5 accent-primary"
                    />
                  </th>
                  <th scope="col" className={th}>
                    {noun === "voter" ? "Voter" : "Member"}
                  </th>
                  <th scope="col" className={cn(th, "max-xl:hidden")}>
                    Membership number
                  </th>
                  <th scope="col" className={cn(th, "max-xl:hidden")}>
                    Registered
                  </th>
                  <th scope="col" className={th}>
                    Status
                  </th>
                  <th scope="col" className={th}>
                    App login
                  </th>
                  <th scope="col" className="w-14 rounded-tr-card">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.id}
                    className={cn("border-border not-first:border-t", selected.has(r.id) && "bg-selected")}
                  >
                    <td className="py-2 pl-4">
                      <input
                        type="checkbox"
                        checked={selected.has(r.id)}
                        onChange={() => toggle(r.id)}
                        aria-label={`Select ${r.full_name}`}
                        className="block size-4.5 accent-primary"
                      />
                    </td>
                    <th scope="row" className={cn(td, "text-left font-normal")}>
                      <Link
                        href={`/app/members/${r.id}`}
                        className="rounded-sm text-base font-semibold break-words text-primary hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {r.full_name}
                      </Link>
                      {r.place ? <p className="text-sm text-muted">{r.place}</p> : null}
                      <p className="font-mono text-sm text-muted xl:hidden">{r.membership_number}</p>
                    </th>
                    <td className={cn(td, "font-mono whitespace-nowrap max-xl:hidden")}>{r.membership_number}</td>
                    <td className={cn(td, "whitespace-nowrap max-xl:hidden")}>{shortDate(r.created_at)}</td>
                    <td className={td}>
                      <StatusPill status={r.status} />
                    </td>
                    <td className={cn(td, "w-60")}>
                      <MemberLoginCell
                        id={r.id}
                        name={r.full_name}
                        hasLogin={!!r.user_id}
                        hasEmail={!!r.email}
                        removed={r.status === "deleted"}
                      />
                    </td>
                    <td className="py-2 pr-3 pl-1">
                      <RowActions id={r.id} name={r.full_name} status={r.status} gate={r.gate ?? null} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="border-t border-border-strong lg:hidden">
            {rows.map((r) => (
              <PhoneRow
                key={r.id}
                row={r}
                selecting={selecting}
                on={selected.has(r.id)}
                onToggle={() => toggle(r.id)}
              />
            ))}
          </ul>
        </>
      )}

      {picked.length > 0 ? (
        // Above the tabs on a phone, which are 4rem tall.
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 -mx-4 flex items-center gap-2 bg-primary px-4 py-3 text-primary-foreground sm:-mx-6 sm:px-6 lg:bottom-4 lg:mx-0 lg:self-start lg:rounded-md lg:py-2 lg:pr-2 lg:pl-4">
          <span role="status" className="mr-auto text-base lg:mr-3 lg:text-sm">
            {counted(picked.length, noun, `${noun}s`)} selected
          </span>
          <Button
            size="sm"
            onClick={clear}
            className="border border-graphic focus-visible:outline-white! max-lg:hidden"
          >
            Clear
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setWriting(true)}
            className="border-transparent! text-primary! focus-visible:outline-white!"
          >
            Message them
          </Button>
        </div>
      ) : null}

      {writing ? (
        <MessageModal
          people={picked}
          noun={noun}
          onClose={() => setWriting(false)}
          onSent={() => {
            setWriting(false);
            setSelecting(false);
            clear();
          }}
        />
      ) : null}
    </div>
  );
}

function PhoneRow({
  row: r,
  selecting,
  on,
  onToggle,
}: {
  row: BulkRow;
  selecting: boolean;
  on: boolean;
  onToggle: () => void;
}) {
  const note = loginNote(r);
  const details = (
    <span className="min-w-0 flex-1 text-sm text-muted">
      <span className="flex items-start justify-between gap-3">
        {selecting ? (
          <span className="min-w-0 text-base font-semibold break-words text-foreground">{r.full_name}</span>
        ) : (
          <Link
            href={`/app/members/${r.id}`}
            className="min-w-0 text-base font-semibold break-words text-foreground after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
          >
            {r.full_name}
          </Link>
        )}
        <StatusPill status={r.status} />
      </span>
      {r.place ? <span className="block">{r.place}</span> : null}
      <span className="block font-mono">{r.membership_number}</span>
      {note ? <span className="block">{note}</span> : null}
    </span>
  );
  return (
    <li className={cn("relative border-b border-border", on && "-mx-4 bg-selected px-4 sm:-mx-6 sm:px-6")}>
      {selecting ? (
        // The whole row is the target, not just the box.
        <label className="flex items-start gap-4 py-3">
          <input
            type="checkbox"
            checked={on}
            onChange={onToggle}
            className="mt-0.5 size-5 shrink-0 accent-primary"
          />
          <span className="sr-only">Select </span>
          {details}
        </label>
      ) : (
        <div className="flex py-3">{details}</div>
      )}
    </li>
  );
}

const MAX = 500;

function MessageModal({
  people,
  noun,
  onClose,
  onSent,
}: {
  people: BulkRow[];
  noun: string;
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

  const many = (n: number) => counted(n, noun, `${noun}s`);
  const reach = people.filter((p) => p.user_id && p.status !== "deleted").length;
  const missed = people.length - reach;

  return (
    <Modal wide onClose={onClose} busy={pending} title={`Message ${many(people.length)}`}>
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
              ? `This ${noun} has no app login, so the message cannot reach them.`
              : `${missed} of ${many(people.length)} ${missed === 1 ? "has" : "have"} no app login, so the message cannot reach them.`}
          </p>
        ) : null}
        <ModalActions apart={false}>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending} disabled={reach === 0}>
            {reach === 0 ? "No one to send to" : `Send to ${many(reach)}`}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
