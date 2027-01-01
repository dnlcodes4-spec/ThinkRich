"use client";

import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { controlClasses, describedBy, FieldNote, labelClasses, LabelText } from "./field";

type InputProps = ComponentProps<"input"> & {
  label?: string;
  hint?: string;
  error?: string;
  /** Control rendered inside the field's trailing edge, e.g. a password reveal. */
  trailing?: React.ReactNode;
};

/**
 * Labelled text input with hint/error and correct a11y wiring (label ↔ input,
 * aria-describedby, aria-invalid). 44px min height; 16px text avoids iOS zoom.
 */
export function Input({ label, hint, error, trailing, id, className, ref, ...props }: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className="flex flex-col gap-2">
      {label && (
        <label htmlFor={inputId} className={labelClasses}>
          <LabelText>{label}</LabelText>
        </label>
      )}
      <div className="relative flex flex-col">
        <input
          id={inputId}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(inputId, hint, error)}
          className={cn(
            "min-h-11",
            controlClasses(error),
            trailing && !className?.includes("pr-") ? "pr-12" : undefined,
            className,
          )}
          {...props}
        />
        {trailing ? (
          <span className="absolute inset-y-0 right-1 flex items-center">{trailing}</span>
        ) : null}
      </div>
      <FieldNote id={inputId} hint={hint} error={error} />
    </div>
  );
}
