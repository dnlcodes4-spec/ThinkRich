"use client";

import { useState, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { Input } from "./input";

type Props = Omit<ComponentProps<typeof Input>, "type" | "trailing">;

/**
 * Password field with a reveal toggle. The button is a real control (keyboard
 * reachable, labelled for screen readers) and never submits the form.
 */
export function PasswordInput(props: Props) {
  const [shown, setShown] = useState(false);

  return (
    <Input
      {...props}
      className={cn("pr-20", props.className)}
      type={shown ? "text" : "password"}
      trailing={
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          className="min-h-9 rounded-sm px-3 text-sm font-medium text-foreground transition-colors hover:bg-selected focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {shown ? "Hide" : "Show"}
        </button>
      }
    />
  );
}
