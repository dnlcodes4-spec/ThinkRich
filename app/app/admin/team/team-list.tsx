"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { RoleModal } from "@/app/app/members/role-modal";
import type { Scope } from "@/app/app/admin/new-account/tiers";
import { Icon } from "@/components/app-shell/icons";
import { Button } from "@/components/ui/button";
import { DeleteModal } from "@/components/ui/delete-modal";
import { FormError } from "@/components/ui/form-error";
import { Modal, ModalActions } from "@/components/ui/modal";
import { AccountPill } from "@/components/ui/status-pill";
import { useToast } from "@/components/ui/toast";
import { popoverRow, usePopover } from "@/components/ui/use-popover";
import { cn } from "@/lib/cn";
import { aRole, roleLabel, type Role } from "@/lib/terms";
import { deleteAdminAccount, setAdminStatus } from "./actions";

export type TeamRow = {
  id: string;
  name: string;
  /** "Alausa, Ikeja". Null when the role covers the whole country. */
  area: string | null;
  active: boolean;
  /** The person looking at the list: nothing here may be done to oneself. */
  self: boolean;
  scope: Scope;
  /** What they can become. Empty: nothing. */
  options: Role[];
  /** Said in every pop-up that takes them out of their post. */
  leaving?: string;
};

type Doing = "menu" | "role" | "pause" | "delete";
/** Tallest the row menu gets, to decide whether it opens upwards. */
const ROOM = 130;
const th = "px-4 py-3 text-left text-xs font-semibold text-muted";
const td = "px-4 py-2";
const round =
  "grid size-11 place-items-center rounded-md text-muted transition-colors hover:bg-nav-active focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

const data = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  return form;
};

/** The people holding one role: a table on a computer, a list on a phone. */
export function TeamList({ rows, role, areaHead }: { rows: TeamRow[]; role: Role; areaHead: string | null }) {
  const { toast } = useToast();
  const [open, setOpen] = useState<{ row: TeamRow; doing: Doing } | null>(null);
  const [waking, setWaking] = useState<string | null>(null);
  const [, start] = useTransition();
  const close = () => setOpen(null);

  // A deleted or moved person leaves the list, and the button that had the
  // keyboard goes with them. It lands on the list instead of the top of the page.
  const list = useRef<HTMLDivElement>(null);
  const acted = useRef(false);
  useEffect(() => {
    if (acted.current && document.activeElement === document.body) list.current?.focus();
    acted.current = false;
  }, [rows]);
  const act = (row: TeamRow) => (doing: Doing) => {
    acted.current = true;
    setOpen({ row, doing });
  };

  function reactivate(row: TeamRow) {
    setWaking(row.id);
    start(async () => {
      const result = await setAdminStatus(data({ profile_id: row.id, active: "true" }));
      toast(result.ok ? `${row.name} can sign in again.` : result.message, result.ok ? "success" : "error");
      setWaking(null);
    });
  }

  const row = open?.row;
  return (
    <div ref={list} tabIndex={-1} aria-label={`${roleLabel(role)}s`} role="group" className="outline-none">
      <div className="rounded-card border border-border max-lg:hidden">
        <table className="w-full table-fixed text-base">
          <caption className="sr-only">{roleLabel(role)}s</caption>
          <thead>
            <tr className="border-b border-border-strong bg-surface-muted">
              <th scope="col" className={cn(th, "rounded-tl-card")}>
                Name
              </th>
              {areaHead ? (
                <th scope="col" className={th}>
                  {areaHead}
                </th>
              ) : null}
              <th scope="col" className={cn(th, "w-36")}>
                Status
              </th>
              <th scope="col" className="w-52 rounded-tr-card">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-border not-first:border-t">
                <th scope="row" className={cn(td, "text-left font-semibold break-words text-foreground")}>
                  {r.name}
                </th>
                {areaHead ? <td className={cn(td, "break-words")}>{r.area}</td> : null}
                <td className={td}>
                  <AccountPill active={r.active} />
                </td>
                <td className="py-2 pr-3 pl-1">
                  {r.self ? (
                    <p className="flex min-h-11 items-center justify-end pr-1 text-sm text-muted">You</p>
                  ) : (
                    <div className="flex min-h-11 items-center justify-end gap-2">
                      {r.options.length > 0 ? (
                        <Button variant="secondary" size="sm" onClick={() => act(r)("role")}>
                          Change role<span className="sr-only"> for {r.name}</span>
                        </Button>
                      ) : null}
                      <RowMenu row={r} busy={waking === r.id} act={act(r)} reactivate={() => reactivate(r)} />
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="border-t border-border-strong lg:hidden">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-2 border-b border-border py-2">
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold break-words text-foreground">{r.name}</p>
              {r.area ? <p className="text-sm break-words text-muted">{r.area}</p> : null}
            </div>
            <AccountPill active={r.active} />
            {r.self ? (
              <p className="grid size-11 place-items-center text-sm text-muted">You</p>
            ) : (
              <button
                type="button"
                aria-haspopup="dialog"
                aria-busy={waking === r.id || undefined}
                aria-label={`Actions for ${r.name}`}
                onClick={() => act(r)("menu")}
                className={cn(round, "-mr-2.5")}
              >
                <Icon name="more" />
              </button>
            )}
          </li>
        ))}
      </ul>

      {row && open.doing === "menu" ? (
        <Modal
          calm
          onClose={close}
          title={row.name}
          description={[roleLabel(role), row.area].filter(Boolean).join(", ")}
        >
          <div className="-mx-4 mt-3">
            {row.options.length > 0 ? (
              <Choice icon="team" onClick={() => act(row)("role")}>
                Change role
              </Choice>
            ) : null}
            <Choices
              row={row}
              act={act(row)}
              reactivate={() => {
                close();
                reactivate(row);
              }}
            />
          </div>
          <ModalActions>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
          </ModalActions>
        </Modal>
      ) : null}
      {row && open.doing === "role" ? (
        <RoleModal
          profileId={row.id}
          name={row.name}
          scope={row.scope}
          options={row.options}
          description={`They are ${aRole(role)}${row.area ? ` for ${row.area}` : ""}.`}
          note={row.leaving}
          onClose={close}
        />
      ) : null}
      {row && open.doing === "pause" ? <PauseModal row={row} onClose={close} /> : null}
      {row && open.doing === "delete" ? (
        <DeleteModal
          name={row.name}
          title={`Delete ${row.name}'s account for good?`}
          description={`Their account and sign-in are removed. This cannot be undone. Their past activity stays on record.${row.leaving ? ` ${row.leaving}` : ""}`}
          remove={(typed) => deleteAdminAccount(data({ profile_id: row.id, confirm_name: typed }))}
          done={`${row.name}'s account was deleted.`}
          onClose={close}
        />
      ) : null}
    </div>
  );
}

function Choice({
  icon,
  danger,
  onClick,
  children,
}: {
  icon: "team" | "pause" | "check" | "trash";
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} className={cn(popoverRow, danger && "text-danger!")}>
      <Icon name={icon} className={cn("size-5", !danger && "text-muted")} />
      {children}
    </button>
  );
}

/** What can be done to an account, in the row menu and in the phone's sheet. */
function Choices({
  row,
  act,
  reactivate,
}: {
  row: TeamRow;
  act: (doing: Doing) => void;
  reactivate: () => void;
}) {
  return (
    <>
      {row.active ? (
        <Choice icon="pause" onClick={() => act("pause")}>
          Pause account
        </Choice>
      ) : (
        <Choice icon="check" onClick={reactivate}>
          Reactivate
        </Choice>
      )}
      <Choice icon="trash" danger onClick={() => act("delete")}>
        Delete for good
      </Choice>
    </>
  );
}

function RowMenu({
  row,
  busy,
  act,
  reactivate,
}: {
  row: TeamRow;
  busy: boolean;
  act: (doing: Doing) => void;
  reactivate: () => void;
}) {
  const { open, setOpen, box, button, onBlur } = usePopover();
  const [up, setUp] = useState(false);
  // A pop-up hands the keyboard back to whatever had it, so that is this button.
  const leave = () => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <div ref={box} onBlur={onBlur} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-busy={busy || undefined}
        aria-label={`Actions for ${row.name}`}
        onClick={() => {
          const below = button.current ? window.innerHeight - button.current.getBoundingClientRect().bottom : ROOM;
          setUp(below < ROOM);
          setOpen((v) => !v);
        }}
        className={cn(round, "pointer-fine:size-9")}
      >
        <Icon name="more" />
      </button>
      {open ? (
        <div
          className={cn(
            "absolute right-0 z-20 w-58 overflow-hidden rounded-lg border border-border-strong bg-surface py-1 shadow-lg",
            up ? "bottom-full mb-1" : "top-full mt-1",
          )}
        >
          <Choices
            row={row}
            act={(doing) => {
              leave();
              act(doing);
            }}
            reactivate={() => {
              leave();
              reactivate();
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

function PauseModal({ row, onClose }: { row: TeamRow; onClose: () => void }) {
  const { toast } = useToast();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <Modal
      onClose={onClose}
      busy={pending}
      title={`Pause ${row.name}'s account?`}
      description={`They cannot sign in until you reactivate them. Their voters and records stay as they are.${row.leaving ? ` ${row.leaving}` : ""}`}
    >
      {error ? (
        <div className="mt-4">
          <FormError message={error} />
        </div>
      ) : null}
      <ModalActions>
        <Button variant="secondary" disabled={pending} onClick={onClose}>
          Cancel
        </Button>
        <Button
          loading={pending}
          onClick={() =>
            start(async () => {
              const result = await setAdminStatus(data({ profile_id: row.id, active: "false" }));
              if (!result.ok) {
                setError(result.message);
                return;
              }
              toast(`${row.name} is paused.`, "success");
              onClose();
            })
          }
        >
          Pause account
        </Button>
      </ModalActions>
    </Modal>
  );
}
