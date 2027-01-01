// Age helpers. Kept out of any "use server" module so it can be a plain (sync)
// export and unit-tested directly.

/**
 * The latest date of birth that is 18 or older on `today`, as YYYY-MM-DD.
 *
 * Mirrors the members_min_age trigger (0006): `date_of_birth <= current_date -
 * interval '18 years'`. Postgres clamps 29 February to the 28th in a non-leap
 * year, so this does too. Dates are compared as calendar dates in UTC, like the
 * database's current_date, never as instants (review F7 item 13).
 */
export function adultCutoff(today: Date = new Date()): string {
  const y = today.getUTCFullYear() - 18;
  const m = today.getUTCMonth();
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const d = Math.min(today.getUTCDate(), lastDay);
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** True for a YYYY-MM-DD string naming a day that exists (31 February does not). */
export function isCalendarDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return y >= 1000 && date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** True when `dob` (a YYYY-MM-DD string) is at least 18 years ago. */
export function isAdult(dob: string, today: Date = new Date()): boolean {
  if (!isCalendarDate(dob)) return false;
  return dob <= adultCutoff(today);
}
