"use client";

import { useActionState, useId, useState } from "react";
import { erasePerson, type EraseState } from "./actions";
import { Button } from "@/components/ui/button";

const initial: EraseState = { status: "idle" };

// Per-result erase control. Collapsed to a single button; expands to a typed-name
// confirmation, because this is irreversible (it hard-deletes the whole person).
export function ErasePersonButton({ memberId, name }: { memberId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(erasePerson, initial);
  const inputId = useId();

  if (state.status === "success") {
    return <p className="text-xs font-semibold text-success">{state.message}</p>;
  }

  if (!open) {
    return (
      <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
        Erase completely
      </Button>
    );
  }

  return (
    <form action={action} className="flex w-full flex-col gap-2">
      <input type="hidden" name="member_id" value={memberId} />
      <input type="hidden" name="expected" value={name} />
      <p className="text-xs text-danger">
        This permanently removes <span className="font-semibold">{name}</span> and every record of them.
        A recovery snapshot is kept for 30 days; after that it cannot be undone. Type their full name to confirm.
      </p>
      <label htmlFor={inputId} className="sr-only">
        Type the full name to confirm
      </label>
      <input
        id={inputId}
        name="confirm"
        autoComplete="off"
        placeholder={name}
        className="min-h-11 rounded-md border border-danger/50 bg-surface px-3 text-base text-foreground placeholder:text-muted focus:outline-2 focus:outline-offset-1 focus:outline-ring"
      />
      {state.status === "error" ? <p className="text-xs text-danger">{state.message}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" variant="destructive" size="sm" loading={pending}>
          Erase permanently
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
