-- 0060: make two rules that lived only in app code hold in the database.
--
-- Review finding F7 items 6 and 8.
--
-- 1. change_requests.field still allowed 'vin', which the app deliberately
--    refuses (app/app/members/change-request-fields.ts): approving a change
--    request applies it as a plain column update, and since CR-0009 a VIN is
--    not a plain column. The database now accepts exactly the app's list.
--    Production has no 'vin' requests (checked 2026-12-16), so nothing breaks.
--    change-request-fields.test.ts pins the two lists together.
--
-- 2. profiles.status was free text, with 'inactive' typed as a literal in the
--    app (admin/team/actions.ts) and in the 0031 trigger. A typo in either
--    would have gone unnoticed. Production holds only 'active' and 'inactive'.

alter table public.change_requests drop constraint change_requests_field_allowed;
alter table public.change_requests add constraint change_requests_field_allowed check (
  field in ('full_name', 'date_of_birth', 'email', 'account_number', 'account_name', 'bank_name')
);

alter table public.profiles add constraint profiles_status_allowed
  check (status in ('active', 'inactive'));
