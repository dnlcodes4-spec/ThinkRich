import type { ReactNode } from "react";
import { Icon } from "@/components/app-shell/icons";
import { cn } from "@/lib/cn";

// The pieces every form field shares, so a text box, a list and a date all look
// and read the same: label above, box, then one line of help OR one error.

/** The box itself. The error edge is 2px drawn inwards, so nothing moves. */
export function controlClasses(error?: string | boolean) {
  return cn(
    "w-full rounded-md border bg-surface px-3 text-base text-foreground placeholder:text-muted focus:outline-2 focus:outline-offset-2 focus:outline-ring disabled:cursor-not-allowed disabled:border-border disabled:bg-slate-100 disabled:text-slate-500",
    error ? "border-danger ring-1 ring-danger ring-inset" : "border-control",
  );
}

const OPTIONAL = / \(optional\)$/;

/** Label text with a trailing "(optional)" set lighter. */
export function LabelText({ children }: { children: string }) {
  if (!OPTIONAL.test(children)) return children;
  return (
    <>
      {children.replace(OPTIONAL, "")} <span className="font-normal text-muted">(optional)</span>
    </>
  );
}

export const labelClasses = "text-sm font-semibold text-foreground";

/** The line under a box: the error when there is one, otherwise the help text. */
export function FieldNote({
  id,
  hint,
  error,
}: {
  /** The field's id; the line gets `<id>-error` or `<id>-hint`. */
  id: string;
  hint?: ReactNode;
  error?: string;
}) {
  if (error) {
    return (
      <p id={`${id}-error`} className="flex items-start gap-1.5 text-sm text-danger">
        <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
        {error}
      </p>
    );
  }
  if (!hint) return null;
  return (
    <p id={`${id}-hint`} className="text-sm text-muted">
      {hint}
    </p>
  );
}

/** What aria-describedby should point at, matching FieldNote's ids. */
export function describedBy(id: string, hint?: ReactNode, error?: string) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}
