-- Review F7 item 10 [migration 0067]: every stored phone number is +234 form.
--
--   1. The profiles and members format checks are validated, not NOT VALID.
--   2. partnership_requests.phone is checked too: a local 0XXXXXXXXXX number,
--      or any other non-canonical form, is refused; +234 and NULL are allowed.
-- One transaction, rolled back.

begin;

do $$
declare
  n int;
  ok boolean;
begin
  -- 1. validated checks
  select count(*) into n from pg_constraint
   where conname in ('profiles_phone_format', 'members_phone_format', 'partnership_requests_phone_format')
     and contype = 'c' and convalidated;
  if n <> 3 then raise exception '1: expected 3 validated phone checks, found %', n; end if;

  -- 2. partnership_requests
  insert into public.partnership_requests (name, organization, email, phone, message)
  values ('Phone Test', 'Phone Test Org', 'phone-ok@test.dev', '+2348031234567', 'A canonical number.');
  insert into public.partnership_requests (name, organization, email, phone, message)
  values ('Phone Test', 'Phone Test Org', 'phone-null@test.dev', null, 'No number given here.');

  ok := false;
  begin
    insert into public.partnership_requests (name, organization, email, phone, message)
    values ('Phone Test', 'Phone Test Org', 'phone-local@test.dev', '08031234567', 'A local number.');
  exception when check_violation then ok := true;
  end;
  if not ok then raise exception '2: local-form phone accepted'; end if;

  ok := false;
  begin
    insert into public.partnership_requests (name, organization, email, phone, message)
    values ('Phone Test', 'Phone Test Org', 'phone-bad@test.dev', '+2346031234567', 'Not a mobile prefix.');
  exception when check_violation then ok := true;
  end;
  if not ok then raise exception '2: non-mobile phone accepted'; end if;

  raise notice 'phone_format_test: all checks passed';
end $$;

rollback;
