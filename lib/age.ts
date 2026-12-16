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

/** True when `dob` (a YYYY-MM-DD string) is at least 18 years ago. */
export function isAdult(dob: string, today: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(Date.parse(`${dob}T00:00:00Z`))) return false;
  return dob <= adultCutoff(today);
}
