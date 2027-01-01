"use client";

import { useEffect, useRef, useState, type FocusEvent } from "react";

/**
 * Open and close for a small panel under a button. Closes on a click outside, on
 * Escape (the keyboard goes back to the button) and when the keyboard leaves it.
 * Plain links and buttons inside, so Tab works as expected.
 */
export function usePopover() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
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

  function onBlur(e: FocusEvent) {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  }
  return { open, setOpen, box, button, onBlur };
}

/** One row in such a panel. */
export const popoverRow =
  "flex min-h-11 w-full items-center gap-3 px-4 text-left text-base text-foreground transition-colors hover:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
