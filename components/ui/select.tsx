"use client";

import { useId, useImperativeHandle, useLayoutEffect, useRef, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { controlClasses, describedBy, FieldNote, labelClasses, LabelText } from "./field";

type SelectProps = ComponentProps<"select"> & {
  label?: string;
  hint?: string;
  error?: string;
};

/**
 * Labelled select, wired like Input. 44px min height; 16px text avoids iOS zoom.
 * The arrow is drawn in globals.css for every select in the dashboard, 12px from
 * the edge, because the browser's own sits hard against it.
 */
export function Select({ label, hint, error, id, className, children, ref, ...props }: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const own = useRef<HTMLSelectElement>(null);
  useImperativeHandle(ref, () => own.current as HTMLSelectElement);

  // React resets a form once its action settles, and that puts a list back on its
  // first option even when its value is held in state. It would then show, and
  // send, something nobody chose. Marking the chosen option as the default makes
  // the reset land on it.
  const { value } = props;
  useLayoutEffect(() => {
    if (value === undefined || !own.current) return;
    for (const option of own.current.options) {
      option.toggleAttribute("selected", option.value === String(value));
    }
  });

  return (
    <div className="flex flex-col gap-2">
      {label && (
        <label htmlFor={selectId} className={labelClasses}>
          <LabelText>{label}</LabelText>
        </label>
      )}
      <select
        id={selectId}
        ref={own}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(selectId, hint, error)}
        className={cn("min-h-11", controlClasses(error), className)}
        {...props}
      >
        {children}
      </select>
      <FieldNote id={selectId} hint={hint} error={error} />
    </div>
  );
}
