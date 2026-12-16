-- 0058: evaluate the caller's context once per query, not once per row.
--
-- Review finding F8 (docs/architecture/reviews/2026-12-15-architecture-review.md).
-- members_select and profiles_select called private.member_in_scope /
-- profile_in_scope for every row, and each call ran private.current_user_role(),
-- current_partner_id() and current_*_id(): SECURITY DEFINER lookups on profiles
-- that Postgres cannot inline or cache across rows. Counting 899 members as the
-- super admin took 228 ms and 3,152 buffer hits; production showed 22.6 million
-- index scans on a 1,140-row profiles table, and the home page's three counts
-- were about 80% of all authenticated query time.
--
-- The fix keeps every predicate EXACTLY as it was and changes only when the
-- caller's values are read:
--   * private.caller_ctx() reads the caller's profile once and returns it as one
--     composite value.
--   * The policies pass it in as `(select private.caller_ctx())`, an
--     uncorrelated subquery, which Postgres runs once per statement as an
--     InitPlan.
--   * private.member_visible / profile_visible take that value and only compare
--     columns: no table reads, so the per-row cost is a cheap function call.
-- Measured in a rolled-back transaction on production: the same count drops
-- from 228 ms to 16 ms, 3,152 buffer hits to 249.
--
-- Why not just wrap the helpers in (select ...) inside member_in_scope: a SQL
-- function is only inlined into the query when its body has no subqueries and
-- no SET clause, so the wrapped calls still ran per row (measured: no change).
--
-- member_in_scope / profile_in_scope stay, redefined on top of the new
-- functions, so the rule has one source and any future caller gets the same
-- answer. The 7 dependent policies are altered in place (ALTER POLICY), so no
-- window exists where a table has no policy.

-- ─────────── caller context ───────────
create type private.caller_ctx as (
  uid uuid,
  role public.user_role,
  partner_id uuid,
  state_id uuid,
  lga_id uuid,
  ward_id uuid,
  polling_unit_id uuid
);

-- uid comes from auth.uid() itself, not from the profile row, so a signed-in
-- user with no profile still matches their own id, exactly as the old
-- `p_id = (select auth.uid())` did. Everything else is null without a profile,
-- which is what the current_* helpers returned.
create function private.caller_ctx()
returns private.caller_ctx language sql stable security definer set search_path = '' as $$
  select ((select auth.uid()), p.role, p.partner_id, p.state_id, p.lga_id, p.ward_id, p.polling_unit_id)::private.caller_ctx
  from (select 1) as one
  left join public.profiles p on p.id = (select auth.uid());
$$;

-- ─────────── pure scope predicates (same logic as 0046) ───────────
create function private.member_visible(
  c private.caller_ctx,
  m_state uuid, m_lga uuid, m_ward uuid, m_pu uuid, m_registered_by uuid, m_user_id uuid, m_partner uuid
) returns boolean language sql immutable set search_path = '' as $$
  select coalesce((
    (c).role = 'super_admin'
  or (
    m_partner is not distinct from (c).partner_id
    and case (c).role
      when 'partner_admin'    then true
      when 'national_admin'   then true
      when 'state_admin'      then m_state = (c).state_id
      when 'lg_admin'         then m_lga = (c).lga_id
      when 'ward_admin'       then m_ward = (c).ward_id
      when 'unit_coordinator' then m_pu = (c).polling_unit_id
      when 'leader'           then m_registered_by = (c).uid
      when 'member'           then m_user_id = (c).uid
      else false
    end
  )), false);
$$;

create function private.profile_visible(
  c private.caller_ctx,
  p_id uuid, p_state uuid, p_lga uuid, p_ward uuid, p_pu uuid, p_partner uuid
) returns boolean language sql immutable set search_path = '' as $$
  select coalesce((
    p_id = (c).uid
  or (c).role = 'super_admin'
  or (
    p_partner is not distinct from (c).partner_id
    and case (c).role
      when 'partner_admin'    then true
      when 'national_admin'   then true
      when 'state_admin'      then p_state = (c).state_id
      when 'lg_admin'         then p_lga = (c).lga_id
      when 'ward_admin'       then p_ward = (c).ward_id
      when 'unit_coordinator' then p_pu = (c).polling_unit_id
      else false
    end
  )), false);
$$;

-- The old entry points, now one line each on top of the same rule.
create or replace function private.member_in_scope(
  m_state uuid, m_lga uuid, m_ward uuid, m_pu uuid, m_registered_by uuid, m_user_id uuid, m_partner uuid
) returns boolean language sql stable set search_path = '' as $$
  select private.member_visible(private.caller_ctx(), m_state, m_lga, m_ward, m_pu, m_registered_by, m_user_id, m_partner);
$$;

create or replace function private.profile_in_scope(
  p_id uuid, p_state uuid, p_lga uuid, p_ward uuid, p_pu uuid, p_partner uuid
) returns boolean language sql stable set search_path = '' as $$
  select private.profile_visible(private.caller_ctx(), p_id, p_state, p_lga, p_ward, p_pu, p_partner);
$$;

grant usage on type private.caller_ctx to anon, authenticated;
grant execute on function private.caller_ctx() to anon, authenticated;
grant execute on function private.member_visible(private.caller_ctx, uuid, uuid, uuid, uuid, uuid, uuid, uuid) to anon, authenticated;
grant execute on function private.profile_visible(private.caller_ctx, uuid, uuid, uuid, uuid, uuid, uuid) to anon, authenticated;

-- ─────────── the 7 policies: same predicates, caller read once ───────────
alter policy members_select on public.members using (
  private.member_visible((select private.caller_ctx()), state_id, lga_id, ward_id, polling_unit_id, registered_by, user_id, partner_id)
);

alter policy members_update on public.members
  using (
    (select private.current_user_role()) <> 'member'
    and private.member_visible((select private.caller_ctx()), state_id, lga_id, ward_id, polling_unit_id, registered_by, user_id, partner_id)
  )
  with check (
    (select private.current_user_role()) <> 'member'
    and private.member_visible((select private.caller_ctx()), state_id, lga_id, ward_id, polling_unit_id, registered_by, user_id, partner_id)
  );

alter policy change_requests_select on public.change_requests using (
  exists (
    select 1 from public.members m
    where m.id = change_requests.member_id
      and private.member_visible((select private.caller_ctx()), m.state_id, m.lga_id, m.ward_id, m.polling_unit_id, m.registered_by, m.user_id, m.partner_id)
  )
);

alter policy opt_out_requests_select on public.opt_out_requests using (
  exists (
    select 1 from public.members m
    where m.id = opt_out_requests.member_id
      and private.member_visible((select private.caller_ctx()), m.state_id, m.lga_id, m.ward_id, m.polling_unit_id, m.registered_by, m.user_id, m.partner_id)
  )
);

alter policy profiles_select on public.profiles using (
  private.profile_visible((select private.caller_ctx()), id, state_id, lga_id, ward_id, polling_unit_id, partner_id)
);

alter policy profiles_insert on public.profiles with check (
  (select private.current_user_role()) = any (array['super_admin','partner_admin','national_admin','state_admin','lg_admin','ward_admin','unit_coordinator']::public.user_role[])
  and ((select private.current_user_role()) = 'super_admin' or private.role_rank(role) > private.role_rank((select private.current_user_role())))
  and ((select private.current_user_role()) = 'super_admin' or role <> 'super_admin')
  and ((select private.current_user_role()) = 'super_admin' or role <> 'partner_admin')
  and ((select private.current_user_role()) = 'super_admin' or partner_id is not distinct from (select private.current_partner_id()))
  and private.profile_visible((select private.caller_ctx()), id, state_id, lga_id, ward_id, polling_unit_id, partner_id)
);

alter policy profiles_update on public.profiles
  using (
    ((select private.current_user_role()) = 'super_admin' or private.role_rank(role) > private.role_rank((select private.current_user_role())))
    and ((select private.current_user_role()) = 'super_admin' or partner_id is not distinct from (select private.current_partner_id()))
    and private.profile_visible((select private.caller_ctx()), id, state_id, lga_id, ward_id, polling_unit_id, partner_id)
  )
  with check (
    ((select private.current_user_role()) = 'super_admin' or private.role_rank(role) > private.role_rank((select private.current_user_role())))
    and ((select private.current_user_role()) = 'super_admin' or role <> 'partner_admin')
    and ((select private.current_user_role()) = 'super_admin' or partner_id is not distinct from (select private.current_partner_id()))
    and private.profile_visible((select private.caller_ctx()), id, state_id, lga_id, ward_id, polling_unit_id, partner_id)
  );
