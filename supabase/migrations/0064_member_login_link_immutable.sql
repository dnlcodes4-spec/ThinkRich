-- 0064: a member's login link cannot be rewritten through the API, and
-- delete_member only removes a login it can prove belongs in the caller's scope.
--
-- Security review of 0063: members_update lets staff update any column of an
-- in-scope member, including user_id. A staffer could point a long-paused
-- member at someone else's login and then delete_member would delete that
-- login (profile and Auth user). The pre-0063 code had the same hole, wider:
-- it deleted whatever profile the row pointed at, whatever its role.
--
-- Fix, two layers:
--   * members.user_id changes only from the service role (provision-login
--     links a new login) or from SECURITY DEFINER functions owned by the
--     migration role (delete_member unlinks). authenticated/anon cannot.
--   * delete_member removes and hands back a login only when it is a
--     member-role profile visible to the caller (private.profile_visible,
--     0058). Anything else is unlinked and left alone.

create function private.members_user_id_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- current_user is the API role for direct PostgREST writes, and the
  -- function owner inside SECURITY DEFINER functions.
  if new.user_id is distinct from old.user_id and current_user in ('authenticated', 'anon') then
    raise exception 'members.user_id cannot be changed here' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger members_user_id_immutable
  before update of user_id on public.members
  for each row execute function private.members_user_id_immutable();

create or replace function public.delete_member(p_member uuid)
returns table (full_name text, passport_photo_url text, delete_auth_user uuid)
language plpgsql security definer set search_path = '' as $$
declare
  c private.caller_ctx := private.caller_ctx();
  m public.members%rowtype := private.lock_member_for_staff(p_member);
  req public.opt_out_requests%rowtype;
  lp public.profiles%rowtype;
  remove_login boolean := false;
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

  -- The login goes with the membership only when it is a member-role profile
  -- the caller can see in their own scope. A staff profile, a profile outside
  -- the caller's scope, or a login with no profile is only unlinked: deleting
  -- an account is never decided by members.user_id alone.
  if m.user_id is not null then
    select * into lp from public.profiles where id = m.user_id;
    remove_login := found and lp.role = 'member'
      and private.profile_visible(c, lp.id, lp.state_id, lp.lga_id, lp.ward_id, lp.polling_unit_id, lp.partner_id);
    if remove_login then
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
    case when remove_login then m.user_id end;
end;
$$;

