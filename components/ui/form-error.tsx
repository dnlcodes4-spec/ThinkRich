"use client";

import { Icon } from "@/components/app-shell/icons";
import { buttonClasses } from "./button";

// Persistent, in-context form-level error. Never a toast: an error the person
// must act on should not time out from under them.
//
// One problem reads as a sentence. Several become "N things to fix", with a
// button per field that jumps to it, so nobody hunts for the highlighted box.

/** Moves to a field by name. Hidden inputs (date, long list) stand for the box beside them. */
function jumpTo(from: HTMLElement, name: string) {
  const el = from.closest("form")?.elements.namedItem(name);
  if (!(el instanceof HTMLElement)) return;
  const target =
    el instanceof HTMLInputElement && el.type === "hidden"
      ? el.parentElement?.querySelector<HTMLElement>("input:not([type=hidden]), button")
      : el;
  target?.focus();
  target?.scrollIntoView?.({ block: "center" });
}

export function FormError({
  message,
  title,
  errors,
  labels,
}: {
  message?: string;
  /** What did not happen, e.g. "Could not register this voter". */
  title?: string;
  /** The action's fieldErrors, with `labels`, turns several mistakes into jump buttons. */
  errors?: Record<string, string | undefined>;
  /** Field name to label, in the order the form shows them. */
  labels?: Record<string, string>;
}) {
  if (!message) return null;
  const lines = message.split("\n").filter(Boolean);
  const fields = Object.entries(labels ?? {}).filter(([name]) => errors?.[name]);
  // Problems with no box of their own still have to be said in words.
  const shown = new Set(fields.map(([name]) => errors?.[name]));
  const rest = lines.filter((line) => !shown.has(line));
  const many = lines.length > 1;

  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-md border border-danger bg-danger-soft p-4 text-base text-foreground"
    >
      <Icon name="alert" className="size-6 shrink-0 text-danger" />
      {many ? (
        <div className="flex min-w-0 flex-col gap-3">
          <p className="font-semibold">{lines.length} things to fix</p>
          {fields.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {fields.map(([name, label]) => (
                <button
                  key={name}
                  type="button"
                  onClick={(e) => jumpTo(e.currentTarget, name)}
                  className={buttonClasses({ variant: "secondary", size: "sm" })}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}
          {(fields.length > 0 ? rest : lines).length > 0 ? (
            <ul className="flex list-disc flex-col gap-1 pl-4">
              {(fields.length > 0 ? rest : lines).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        <div className="min-w-0">
          {title ? <p className="font-semibold">{title}</p> : null}
          <p>{lines[0] ?? message}</p>
        </div>
      )}
    </div>
  );
}
