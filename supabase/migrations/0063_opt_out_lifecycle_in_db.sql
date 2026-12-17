-- 0063: the membership opt-out lifecycle is authorized in the database, and
-- each step is one transaction.
--
-- Review findings F1 and F2, second slice (0062 did corrections and
-- notifications). See docs/architecture/reviews/2026-12-15-architecture-review.md.
--
-- Before: app/app/members/lifecycle-actions.ts checked ownership or scope in
-- TypeScript and then chained about 12 service-role writes (freeze the member,
-- insert the opt-out request, resolve it, anonymise, release the VIN, delete
-- the login profile). A failure between them left half a transition: a frozen
-- member with no open request, or a reactivated member whose request still
-- read "frozen".
--
-- After: four functions. Each derives or checks the caller itself, then makes
-- every database change of its step together or not at all. What stays in the
-- app is what lives outside Postgres (Storage photo, Auth user) and the side
-- effects (notifications, activity log).
--
--   request_opt_out(reason)   own active member row: freeze + open request
--   cancel_opt_out()          own frozen member row: reactivate + resolve
--   reactivate_member(id)     staff, in scope: reactivate + resolve
--   delete_member(id)         staff, in scope, retention elapsed: erase PII,
--                             release the VIN, delete a member-role login
--                             profile, resolve
--
-- Behaviour change on purpose: delete_member removes the login profile only
-- when its role is 'member'. Before, deleting the member record of a staffer
-- (a profile that also has a members row) tried to delete their staff account
-- too; for a self-registered staffer the registered_by RESTRICT blocked it
-- part-way. A staff login is now only unlinked.

-- The retention window lives here now, not in a TypeScript constant.
-- 30 days is our default; the client has not confirmed a retention policy.
create function private.opt_out_retention() returns interval
language sql immutable set search_path = '' as $$ select interval '30 days' $$;
revoke execute on function private.opt_out_retention() from public, anon;

-- ─────────── member: opt out ───────────
create function public.request_opt_out(p_reason text default null)
returns table (member_id uuid, full_name text, registered_by uuid)
language plpgsql security definer set search_path = '' as $$
declare
  m public.members%rowtype;
begin
  select * into m from public.members
   where user_id = (select auth.uid()) and status <> 'deleted'
   for no key update;
  if not found then
    raise exception 'not a member' using errcode = '42501';
  end if;
  if m.status <> 'active' then
    raise exception 'membership not active' using errcode = 'P0002';
  end if;
  if length(btrim(coalesce(p_reason, ''))) > 500 then
    raise exception 'reason too long' using errcode = '22001';
  end if;

  update public.members set status = 'frozen', frozen_at = now() where id = m.id;
  insert into public.opt_out_requests (member_id, reason, status, retention_until, requested_at)
  values (m.id, nullif(btrim(p_reason), ''), 'frozen', now() + private.opt_out_retention(), now());

  return query select m.id, m.full_name, m.registered_by;
end;
$$;

-- ─────────── member: change their mind ───────────
create function public.cancel_opt_out()
returns table (member_id uuid, full_name text, registered_by uuid)
language plpgsql security definer set search_path = '' as $$
declare
  m public.members%rowtype;
begin
  select * into m from public.members
   where user_id = (select auth.uid()) and status <> 'deleted'
   for no key update;
  if not found then
    raise exception 'not a member' using errcode = '42501';
  end if;
  if m.status <> 'frozen' then
    raise exception 'membership is not paused' using errcode = 'P0002';
  end if;

  update public.members set status = 'active', frozen_at = null where id = m.id;
  update public.opt_out_requests
     set status = 'reactivated', resolved_at = now(), resolved_by = (select auth.uid())
   where opt_out_requests.member_id = m.id and status = 'frozen';

  return query select m.id, m.full_name, m.registered_by;
end;
$$;

-- Shared staff gate: any non-member role, and the member must be visible to
-- the caller under the same predicate as members_select (0058), so the
-- partner partition is the same as for reading.
create function private.lock_member_for_staff(p_member uuid)
returns public.members
language plpgsql security definer set search_path = '' as $$
declare
  c private.caller_ctx := private.caller_ctx();
  m public.members%rowtype;
begin
  if c.role is null or c.role = 'member' then
    raise exception 'role cannot manage memberships' using errcode = '42501';
  end if;
  select * into m from public.members where id = p_member for no key update;
  if not found or not private.member_visible(c, m.state_id, m.lga_id, m.ward_id, m.polling_unit_id, m.registered_by, m.user_id, m.partner_id) then
    raise exception 'member is outside your scope' using errcode = '42501';
  end if;
  return m;
end;
$$;
revoke execute on function private.lock_member_for_staff(uuid) from public, anon, authenticated;

-- ─────────── staff: reactivate ───────────
create function public.reactivate_member(p_member uuid)
returns table (full_name text, user_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  m public.members%rowtype := private.lock_member_for_staff(p_member);
begin
  if m.status <> 'frozen' then
    raise exception 'membership is not paused' using errcode = 'P0002';
  end if;

  update public.members set status = 'active', frozen_at = null where id = m.id;
  update public.opt_out_requests
     set status = 'reactivated', resolved_at = now(), resolved_by = (select auth.uid())
   where opt_out_requests.member_id = m.id and status = 'frozen';

  return query select m.full_name, m.user_id;
end;
$$;

-- ─────────── staff: permanent deletion ───────────
-- Returns what the app still has to clean up outside Postgres: the photo path
-- (Storage) and the login to delete from Auth (null when the login was a
-- staff account, which is only unlinked).
create function public.delete_member(p_member uuid)
returns table (full_name text, passport_photo_url text, delete_auth_user uuid)
language plpgsql security definer set search_path = '' as $$
declare
  m public.members%rowtype := private.lock_member_for_staff(p_member);
  req public.opt_out_requests%rowtype;
  login_role public.user_role;
begin
  if m.status <> 'frozen' then
    raise exception 'membership is not paused' using errcode = 'P0002';
  end if;
  select * into req from public.opt_out_requests
   where opt_out_requests.member_id = m.id and status = 'frozen'
   for update;
  if not found or req.retention_until > now() then
    raise exception 'retention window has not elapsed' using errcode = 'P0002';
  end if;

  -- Erase PII; keep the immutable membership number + geography as a tombstone.
  update public.members
     set status = 'deleted', deleted_at = now(), full_name = '(deleted)',
         nin = null, vin_id = null, email = null, date_of_birth = null,
         account_number = null, account_name = null, bank_name = null,
         passport_photo_url = null, user_id = null
   where id = m.id;

  -- The login: a member-role profile goes with the membership; a staff
  -- profile is left alone (the members row no longer points at it). A login
  -- with no profile at all (login_role null) is still handed back for Auth
  -- deletion, as the old code did.
  if m.user_id is not null then
    select role into login_role from public.profiles where id = m.user_id;
    if login_role = 'member' then
      delete from public.profiles where id = m.user_id;
    end if;
  end if;

  -- Release the voter ID. A bare VIN still identifies a real person against
  -- INEC's register. It is a shared row (ADR-0015), so it goes only once
  -- nothing points at it; the FKs are ON DELETE RESTRICT, so a mistake fails
  -- the whole deletion rather than cascading.
  if m.vin_id is not null
     and not exists (select 1 from public.members where vin_id = m.vin_id)
     and not exists (select 1 from public.profiles where vin_id = m.vin_id) then
    delete from public.voter_ids where vin = m.vin_id;
  end if;

  update public.opt_out_requests
     set status = 'deleted', resolved_at = now(), resolved_by = (select auth.uid())
   where id = req.id;

  return query select m.full_name, m.passport_photo_url,
    case when login_role is null or login_role = 'member' then m.user_id end;
end;
$$;

revoke execute on function public.request_opt_out(text) from public, anon;
revoke execute on function public.cancel_opt_out() from public, anon;
revoke execute on function public.reactivate_member(uuid) from public, anon;
revoke execute on function public.delete_member(uuid) from public, anon;
grant execute on function public.request_opt_out(text) to authenticated;
grant execute on function public.cancel_opt_out() to authenticated;
grant execute on function public.reactivate_member(uuid) to authenticated;
grant execute on function public.delete_member(uuid) to authenticated;
