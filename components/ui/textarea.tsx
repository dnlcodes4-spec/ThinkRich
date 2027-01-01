"use client";

import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { controlClasses, describedBy, FieldNote, labelClasses, LabelText } from "./field";

type TextareaProps = ComponentProps<"textarea"> & {
  label?: string;
  hint?: string;
  error?: string;
};

/** Labelled multi-line input, wired like Input. */
export function Textarea({ label, hint, error, id, className, ref, ...props }: TextareaProps) {
  const generatedId = useId();
  const areaId = id ?? generatedId;

  return (
    <div className="flex flex-col gap-2">
      {label && (
        <label htmlFor={areaId} className={labelClasses}>
          <LabelText>{label}</LabelText>
        </label>
      )}
      <textarea
        id={areaId}
        ref={ref}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(areaId, hint, error)}
        className={cn("py-2", controlClasses(error), className)}
        {...props}
      />
      <FieldNote id={areaId} hint={hint} error={error} />
    </div>
  );
}
