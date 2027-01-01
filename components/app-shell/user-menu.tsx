"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/login/actions";
import { initials } from "@/lib/initials";
import { Icon } from "./icons";

// The account menu in the header: who is signed in, their account page, and
// sign out. Plain links and a button in a panel, so Tab works as expected.
// Closes on a click outside, on Escape (focus returns to the button) and when
// focus leaves it.
export function UserMenu({ name, roleLabel, email }: { name: string; roleLabel: string; email: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    }
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const row =
    "flex min-h-11 w-full items-center gap-3 px-4 text-left text-base text-foreground transition-colors hover:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

  return (
    <div
      ref={ref}
      className="relative shrink-0"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Your account${name ? `, ${name}` : ""}${roleLabel ? `, ${roleLabel}` : ""}`}
        className="flex h-11 min-w-11 items-center justify-center gap-2 rounded-md px-1 text-foreground transition-colors hover:bg-selected focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:h-10"
      >
        <span className="grid size-8 place-items-center rounded-full bg-nav-active text-xs font-semibold text-primary">
          {initials(name || email)}
        </span>
        <Icon name="chevron" className="hidden size-4 md:block" />
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2 w-66 overflow-hidden rounded-lg border border-border-strong bg-surface shadow-lg">
          <div className="border-b border-border px-4 py-3">
            <p className="text-base font-semibold text-foreground">{name || "Your account"}</p>
            <p className="text-sm text-muted">{roleLabel}</p>
            {email ? <p className="text-sm break-words text-muted">{email}</p> : null}
          </div>
          <Link href="/app/account" onClick={() => setOpen(false)} className={row}>
            <Icon name="profile" className="size-5 text-muted" />
            Your account
          </Link>
          <form action={signOut} className="border-t border-border">
            <button type="submit" className={row}>
              <Icon name="signout" className="size-5 text-muted" />
              Sign out
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
