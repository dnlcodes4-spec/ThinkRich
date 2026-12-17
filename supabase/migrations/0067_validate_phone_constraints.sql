-- Review F7 item 10: every stored phone number is in the one canonical form.
--
-- 0032 added the +234 format checks on profiles and members NOT VALID, so rows
-- older than the check were never proven. Checked against production on
-- 2026-12-17: none fail (385 profile and 908 member numbers), so both are
-- validated here and from now on hold for every row, not only new ones.
--
-- partnership_requests.phone had no check at all. The public form normalises
-- since #112, but one request from before that holds a local 0XXXXXXXXXX
-- number. It is rewritten to +234 the same way lib/phone.ts does (drop the
-- trunk 0), and then the same check is added, validated.

update public.partnership_requests
   set phone = '+234' || substr(phone, 2)
 where phone ~ '^0[789]\d{9}$';

alter table public.partnership_requests
  add constraint partnership_requests_phone_format
  check (phone is null or phone ~ '^\+234[789]\d{9}$');

alter table public.profiles validate constraint profiles_phone_format;
alter table public.members validate constraint members_phone_format;
