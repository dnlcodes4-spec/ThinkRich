-- 0066: one rule for a person's full name, enforced in the database.
--
-- Review F7 item 11. The app checked `trim().min(2)` in six places with no
-- maximum, and the database checked nothing. lib/full-name.ts now holds the
-- rule (FULL_NAME_MIN / FULL_NAME_MAX); these constraints hold the same bounds
-- and lib/sql-parity.test.ts pins the two together. Existing data was checked
-- first: 2 to 35 characters on members and profiles, none on candidacies.

alter table public.members
  add constraint members_full_name_length check (length(btrim(full_name)) between 2 and 120);
alter table public.profiles
  add constraint profiles_full_name_length check (length(btrim(full_name)) between 2 and 120);
alter table public.candidacies
  add constraint candidacies_full_name_length check (length(btrim(full_name)) between 2 and 120);

-- A name correction outside those bounds would be filed and then fail at every
-- review, so submit_change_request refuses it up front.
create or replace function public.submit_change_request(p_field text, p_new_value text, p_reason text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_member public.members%rowtype;
  v_id uuid;
begin
  select * into v_member from public.members
   where user_id = (select auth.uid()) and status <> 'deleted';
  if not found then
    raise exception 'not a member' using errcode = '42501';
  end if;
  if v_member.status <> 'active' then
    raise exception 'membership not active' using errcode = '42501';
  end if;
  if coalesce(btrim(p_new_value), '') = '' then
    raise exception 'new value required' using errcode = '22023';
  end if;
  -- The function is callable directly through the API, so it validates on its
  -- own rather than trusting the app's form checks.
  if length(btrim(p_new_value)) > 200 or length(coalesce(p_reason, '')) > 500 then
    raise exception 'value too long' using errcode = '22001';
  end if;
  -- A name outside the members_full_name_length bounds is refused now, not at review.
  if p_field = 'full_name' and length(btrim(p_new_value)) not between 2 and 120 then
    raise exception 'full name must be 2 to 120 characters' using errcode = '22001';
  end if;
  -- A date that cannot be applied is refused now (22007/22008), not at review.
  if p_field = 'date_of_birth' then
    perform btrim(p_new_value)::date;
  end if;
  if p_field = 'email' and btrim(p_new_value) !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'invalid email' using errcode = '22023';
  end if;

  -- change_requests_field_allowed rejects any field outside the correctable
  -- list; change_requests_one_pending rejects a second pending request (23505).
  insert into public.change_requests (member_id, field, new_value, reason)
  values (
    v_member.id,
    p_field,
    -- Emails are stored lower-cased to match the case-insensitive unique index (0030).
    case when p_field = 'email' then lower(btrim(p_new_value)) else btrim(p_new_value) end,
    nullif(btrim(p_reason), '')
  )
  returning id into v_id;
  return v_id;
end;
$$;

