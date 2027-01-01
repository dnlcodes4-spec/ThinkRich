"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/app-shell/icons";
import type { MemberStatus } from "@/components/ui/status-pill";
import { popoverRow, usePopover } from "@/components/ui/use-popover";
import { cn } from "@/lib/cn";
import { shortDate } from "@/lib/dates";
import { DeleteModal, useReactivate, type DeleteGate } from "./lifecycle";

/** Tallest this menu gets, to decide whether it opens upwards. */
const ROOM = 200;

/** The "..." at the end of a row: everything that is not the login. */
export function RowActions({
  id,
  name,
  status,
  gate,
}: {
  id: string;
  name: string;
  status: MemberStatus;
  gate: DeleteGate;
}) {
  const { open, setOpen, box, button, onBlur } = usePopover();
  const [up, setUp] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { reactivate, pending } = useReactivate(id, name);

  return (
    <>
      <div ref={box} onBlur={onBlur} className="relative flex justify-end">
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-busy={pending || undefined}
          aria-label={`Actions for ${name}`}
          onClick={() => {
            const below = button.current ? window.innerHeight - button.current.getBoundingClientRect().bottom : ROOM;
            setUp(below < ROOM);
            setOpen((v) => !v);
          }}
          className="grid size-11 place-items-center rounded-md text-muted transition-colors hover:bg-nav-active focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring pointer-fine:size-9"
        >
          <Icon name="more" />
        </button>
        {open ? (
          <div
            className={cn(
              "absolute right-0 z-20 w-64 overflow-hidden rounded-lg border border-border-strong bg-surface py-1 shadow-lg",
              up ? "bottom-full mb-1" : "top-full mt-1",
            )}
          >
            <Link href={`/app/members/${id}`} className={popoverRow}>
              <Icon name="profile" className="size-5 text-muted" />
              View details
            </Link>
            {status === "active" ? (
              <a href={`/app/members/${id}/card`} onClick={() => setOpen(false)} className={popoverRow}>
                <Icon name="card" className="size-5 text-muted" />
                Download card
              </a>
            ) : null}
            {status === "frozen" ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  button.current?.focus();
                  reactivate();
                }}
                className={popoverRow}
              >
                <Icon name="check" className="size-5 text-muted" />
                Reactivate
              </button>
            ) : null}
            {status === "frozen" && gate?.due ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  // The pop-up hands the keyboard back to whatever had it.
                  button.current?.focus();
                  setDeleting(true);
                }}
                className={cn(popoverRow, "text-danger!")}
              >
                <Icon name="trash" className="size-5" />
                Delete for good
              </button>
            ) : status === "frozen" && gate ? (
              <p className="border-t border-border px-4 py-2 text-sm text-muted">
                Can be deleted from {shortDate(gate.from)}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
      {deleting ? <DeleteModal id={id} name={name} onClose={() => setDeleting(false)} /> : null}
    </>
  );
}
