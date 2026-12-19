"use client";

import { useEffect, useRef, useState } from "react";
import { buttonClasses } from "./button";
import { cn } from "@/lib/cn";

type CopyState = "idle" | "copied" | "failed";

/**
 * A generated temporary password with a Copy button beside it. The password is
 * shown once and never stored, so every screen that reveals one uses this.
 *
 * If the browser refuses clipboard access, the password is selected instead and
 * the person is told to copy it by hand: it must never look copied when it isn't.
 */
export function TempPassword({ value, className }: { value?: string; className?: string }) {
  const [state, setState] = useState<CopyState>("idle");
  const textRef = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!value) return null;
  const password = value;

  async function copy() {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(password);
      setState("copied");
      timer.current = setTimeout(() => setState("idle"), 2500);
    } catch {
      if (textRef.current) window.getSelection()?.selectAllChildren(textRef.current);
      setState("failed");
    }
  }

  return (
    <span className={cn("flex flex-col items-start gap-1", className)}>
      {/* Never wraps: the button stays beside the password, even at 360px. */}
      <span className="flex max-w-full items-center gap-1.5">
        <code
          ref={textRef}
          className="flex min-h-11 min-w-0 items-center rounded-md border border-border bg-surface-muted px-2 font-mono text-sm font-bold break-all text-foreground select-all"
        >
          {password}
        </code>
        <button
          type="button"
          onClick={copy}
          aria-label="Copy password"
          className={buttonClasses({ variant: "secondary", size: "compact" })}
        >
          {/* No icon when copied, so the button keeps its width. */}
          {state === "copied" ? null : <CopyIcon />}
          {state === "copied" ? "Copied" : "Copy"}
        </button>
      </span>
      <span role="status" className={state === "failed" ? "text-xs text-danger" : "sr-only"}>
        {state === "copied"
          ? "Password copied."
          : state === "failed"
            ? "Could not copy automatically. The password is selected: copy it by hand."
            : ""}
      </span>
    </span>
  );
}

function CopyIcon() {
  return (
    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    </svg>
  );
}
