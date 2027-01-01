-- 0072: hand one person's voters over to someone else (CR-0035).
--
-- members.registered_by is NOT NULL and ON DELETE RESTRICT, so an account that
-- registered anyone could never be deleted, and nothing in the app could move
-- its voters: CR-0009 planned that step and it was never built. Staff who filled
-- in their own membership are their own registrar, so they were stuck too.
--
-- The function is the authority (ADR-0020: a change to a row goes through RLS or
-- an RPC that checks role and scope in the same transaction):
--   * the caller must outrank the person losing the voters, in the caller's own
--     area and organisation: the same rule as profiles_update (0058);
--   * the person receiving them must be an active member of staff in the same
--     organisation as the voters, and be the caller or in the caller's area;
--   * everything they registered moves, removed voters and their own membership
--     included, because any one of them blocks the deletion. That covers records
--     the caller cannot see: voters registered elsewhere while the person held a
--     wider role, and members moved to a partner since (0056 keeps registered_by).
--     A coordinator sees voters by area and organisation, so taking them shows
--     nobody new. A LEADER sees everyone registered under them, wherever they
--     live. So voters of this organisation that the caller cannot see go to
--     nobody but the caller: not to a leader, and not to a coordinator whom the
--     caller could make a leader afterwards. Someone more senior can move them.
-- Who looks after a voter changes; nothing else about the voter does.
--
-- Rollback: drop function public.hand_over_voters(uuid, uuid). Moved voters stay
-- where they are; the activity log says who had them.

create function public.hand_over_voters(p_from uuid, p_to uuid)
returns integer -- how many records moved
language plpgsql security definer set search_path = '' as $$
declare
  c private.caller_ctx := private.caller_ctx();
  f public.profiles%rowtype;
  t public.profiles%rowtype;
  n integer;
begin
  if c.role is null or c.role in ('leader', 'member') then
    raise exception 'role cannot move voters' using errcode = '42501';
  end if;
  if p_from = p_to then
    raise exception 'choose someone else' using errcode = '22023';
  end if;

  -- Both rows, in one order, so two hand-overs cannot wait on each other.
  perform 1 from public.profiles where id in (p_from, p_to) order by id for no key update;
  select * into f from public.profiles where id = p_from;
  select * into t from public.profiles where id = p_to;

  if f.id is null or f.id = c.uid
     or not private.profile_visible(c, f.id, f.state_id, f.lga_id, f.ward_id, f.polling_unit_id, f.partner_id)
     or not (c.role = 'super_admin' or private.role_rank(f.role) > private.role_rank(c.role)) then
    raise exception 'that account is not yours to change' using errcode = '42501';
  end if;
  if t.id is null or t.role = 'member' or t.status <> 'active'
     or t.partner_id is distinct from f.partner_id
     or not private.profile_visible(c, t.id, t.state_id, t.lga_id, t.ward_id, t.polling_unit_id, t.partner_id) then
    raise exception 'that person cannot take these voters' using errcode = 'P0002';
  end if;

  if t.id <> c.uid and exists (
    select 1 from public.members m
     where m.registered_by = f.id
       and m.partner_id is not distinct from f.partner_id
       and not private.member_visible(c, m.state_id, m.lga_id, m.ward_id, m.polling_unit_id, m.registered_by, m.user_id, m.partner_id)
  ) then
    raise exception 'some of these voters are outside your area' using errcode = 'P0002';
  end if;

  update public.members set registered_by = t.id where registered_by = f.id;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.hand_over_voters(uuid, uuid) from public, anon;
grant execute on function public.hand_over_voters(uuid, uuid) to authenticated;
