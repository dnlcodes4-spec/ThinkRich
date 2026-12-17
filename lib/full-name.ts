import { z } from "zod";

// One rule for a person's full name (review F7 item 11). It was written six
// times as `trim().min(2)` with no maximum and no database check. The same
// bounds are now a CHECK on members, profiles and candidacies (migration 0066),
// pinned to these constants by lib/sql-parity.test.ts. The longest real name
// in production when this was set was 35 characters.
export const FULL_NAME_MIN = 2;
export const FULL_NAME_MAX = 120;
export const FULL_NAME_TOO_LONG = `Use ${FULL_NAME_MAX} characters or fewer.`;

// `required` is the message for a missing or too-short name, worded per form
// ("Enter your full name.", "Enter the voter's full name.").
export function fullNameField(required: string) {
  return z.string().trim().min(FULL_NAME_MIN, required).max(FULL_NAME_MAX, FULL_NAME_TOO_LONG);
}
