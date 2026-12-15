-- Accept 18- OR 19-character VINs (field feedback, Dec 2026).
--
-- INEC cards are inconsistent: most VINs are 19 alphanumeric characters, but some
-- real cards carry 18, and those were being rejected at registration. Widen the
-- `voter_ids_format` check from exactly 19 to the 18–19 range. This mirrors
-- lib/vin.ts (VIN_MIN_LENGTH / VIN_MAX_LENGTH); keep the two in step.
--
-- Safe / expand-only: every VIN already stored is 19 characters (verified in
-- prod: 1,215 rows, all length 19), so relaxing the lower bound rejects nothing
-- that currently validates and invalidates no existing row. Uppercase-alnum and
-- the primary-key normalisation guarantees are unchanged.

alter table public.voter_ids drop constraint voter_ids_format;
alter table public.voter_ids
  add constraint voter_ids_format check (vin ~ '^[0-9A-Z]{18,19}$');
