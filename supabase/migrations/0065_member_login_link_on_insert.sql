-- 0065: the login link is also closed on INSERT.
--
-- Security review of 0064: the members_user_id_immutable trigger covered
-- UPDATE only. members_insert lets staff insert a member in their scope, and
-- nothing stopped them setting user_id to someone else's login on the way in.
-- members_sync_profile_scope would then copy the new member's geography onto
-- that login, which also makes delete_member's profile_visible check pass.
--
-- No legitimate API-role insert sets user_id: registration (register/actions.ts)
-- leaves it null; provision-login and self-registration
-- (account/membership-actions.ts) use the service role. So API roles may now
-- neither set nor change it.
--
-- What this makes true: members.user_id is written only by the service role
-- or by SECURITY DEFINER functions. That is the guarantee delete_member relies
-- on. Its profile_visible check stays as a second layer, but it is NOT proof
-- of ownership on its own, because a linked login's geography mirrors its
-- member row by design (0026).

create or replace function private.members_user_id_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- current_user is the API role for direct PostgREST writes, and the
  -- function owner inside SECURITY DEFINER functions.
  if current_user in ('authenticated', 'anon') and (
       (tg_op = 'INSERT' and new.user_id is not null)
    or (tg_op = 'UPDATE' and new.user_id is distinct from old.user_id)
  ) then
    raise exception 'members.user_id cannot be set here' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger members_user_id_immutable on public.members;
create trigger members_user_id_immutable
  before insert or update of user_id on public.members
  for each row execute function private.members_user_id_immutable();
