"use client";

import { useId, useState } from "react";
import { isCalendarDate } from "@/lib/age";
import { cn } from "@/lib/cn";
import { controlClasses, describedBy, FieldNote, labelClasses } from "./field";

const digits = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);

/**
 * What the form submits: YYYY-MM-DD, or "" when nothing was typed. A part-filled
 * or impossible date is sent as "invalid", so the server refuses it instead of
 * reading it as left blank.
 */
export function toIsoDate(day: string, month: string, year: string) {
  if (!day && !month && !year) return "";
  const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return isCalendarDate(iso) ? iso : "invalid";
}

function parts(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? { day: String(Number(m[3])), month: String(Number(m[2])), year: m[1] } : { day: "", month: "", year: "" };
}

/**
 * Date of birth as three boxes. A calendar is slow for a date decades ago, so
 * people type it instead. The parts stay in state, which keeps them through
 * React's reset of the form after a failed save.
 */
export function DateOfBirthInput({
  name = "date_of_birth",
  label = "Date of birth",
  hint,
  error,
  defaultValue = "",
}: {
  name?: string;
  label?: string;
  hint?: string;
  error?: string;
  defaultValue?: string;
}) {
  const id = useId();
  const [value, setValue] = useState(() => parts(defaultValue));
  const iso = toIsoDate(value.day, value.month, value.year);

  const box = (key: "day" | "month" | "year", text: string, max: number, width: string) => (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-muted">{text}</span>
      <input
        inputMode="numeric"
        autoComplete="off"
        value={value[key]}
        onChange={(e) => setValue((v) => ({ ...v, [key]: digits(e.target.value, max) }))}
        aria-invalid={error ? true : undefined}
        className={cn("min-h-11", controlClasses(error), width)}
      />
    </label>
  );

  return (
    <fieldset
      className="flex min-w-0 flex-col gap-2 border-0 p-0"
      aria-describedby={describedBy(id, hint, error)}
    >
      <legend className={cn(labelClasses, "mb-1")}>{label}</legend>
      <input type="hidden" name={name} value={iso} />
      <div className="flex gap-3">
        {box("day", "Day", 2, "w-16")}
        {box("month", "Month", 2, "w-16")}
        {box("year", "Year", 4, "w-24")}
      </div>
      <FieldNote id={id} hint={hint} error={error} />
    </fieldset>
  );
}
