"use client";

import { useEffectEvent, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * The one pop-up style (CR-0034). In the middle on a computer, up from the bottom
 * on a phone. It is a native <dialog>, so the browser keeps the keyboard inside
 * it, makes the page behind inert and closes it on Esc.
 *
 * Four kinds: asking first (navy), showing a result (`persistent`, stays until
 * Done), permanent (red button, and they type the name), and a small form.
 *
 * Nothing closes it by pressing outside: that would lose what they typed.
 *
 * It is open for as long as it is rendered: `{open ? <Modal … /> : null}`. Keep the
 * form's state in the component that renders it, so each opening starts clean.
 */
export function Modal({
  onClose,
  title,
  description,
  busy = false,
  persistent = false,
  wide = false,
  calm = false,
  children,
}: {
  onClose: () => void;
  title: string;
  description?: ReactNode;
  /** While the action runs, Esc does nothing. */
  busy?: boolean;
  /** For something shown once, like a password: only its own button closes it. */
  persistent?: boolean;
  wide?: boolean;
  /** Starts on the pop-up itself, not its first box, so a phone's keyboard stays down. */
  calm?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();
  const stays = busy || persistent;
  // Chrome closes a dialog after a few presses of Esc (or Back on Android) whatever
  // the page says. A password shown once would be gone, so it opens again.
  const closed = useEffectEvent((dialog: HTMLDialogElement) => {
    if (stays) dialog.showModal();
    else onClose();
  });

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // "close" arrives late. React's development double mount closes and reopens the
    // dialog, so an event from the first time must not shut the second.
    const onNativeClose = () => {
      if (!dialog.open) closed(dialog);
    };
    dialog.addEventListener("close", onNativeClose);
    dialog.showModal();
    if (calm) dialog.focus();
    return () => {
      // Closing it ourselves, before it leaves the page, is what returns the
      // keyboard to the button that opened it.
      dialog.removeEventListener("close", onNativeClose);
      dialog.close();
    };
  }, [calm]);

  return (
    <dialog
      ref={ref}
      tabIndex={calm ? -1 : undefined}
      aria-labelledby={titleId}
      aria-describedby={description ? textId : undefined}
      onKeyDown={(e) => {
        if (e.key === "Escape" && stays) e.preventDefault();
      }}
      onCancel={(e) => {
        if (e.target === e.currentTarget && stays) e.preventDefault();
      }}
      className={cn(
        // Text settings are spelled out because it may open from inside a table cell.
        "mx-auto mt-auto mb-0 max-h-[calc(100dvh-2rem)] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[1.25rem] bg-surface px-6 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-left text-base font-normal whitespace-normal text-foreground shadow-2xl outline-none backdrop:bg-slate-900/50",
        "sm:my-auto sm:rounded-[1.25rem] sm:p-6",
        wide ? "sm:max-w-[32.5rem]" : "sm:max-w-120",
        "motion-safe:transition-[opacity,translate] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:translate-y-8 motion-safe:starting:opacity-0 motion-safe:sm:starting:translate-y-2",
      )}
    >
      <div aria-hidden="true" className="mx-auto mb-4 h-1 w-10 rounded-full bg-border-strong sm:hidden" />
      <h2 id={titleId} className="text-xl font-semibold text-balance break-words text-foreground">
        {title}
      </h2>
      {description ? (
        <p id={textId} className="mt-2 text-base text-muted">
          {description}
        </p>
      ) : null}
      {children}
    </dialog>
  );
}

/**
 * The buttons. Write Cancel first and the main one last: on a computer they sit
 * on the right in that order, on a phone they stack with the main one on top.
 * Inside a form that already spaces its children, pass `apart={false}`.
 */
export function ModalActions({ apart = true, children }: { apart?: boolean; children: ReactNode }) {
  return (
    <div className={cn("flex flex-col-reverse gap-3 sm:flex-row sm:justify-end", apart ? "mt-6" : "mt-2")}>
      {children}
    </div>
  );
}
