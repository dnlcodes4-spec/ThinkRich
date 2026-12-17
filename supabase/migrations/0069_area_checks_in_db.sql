-- 0069: one definition of "may this caller create this row here", shared by the
-- insert policies and the app (review F7 item 7).
--
-- Register, add ward, add polling unit and new account each re-implemented the
-- caller's area check in TypeScript, and none of them knew the partner rules
-- (a partner's partition, a partner admin's state ceiling for polling units).
-- For new account it was worse than a copy: the profile is inserted with the
-- service role, so RLS never runs and the TypeScript check was the only one.
--
-- Each insert policy's predicate moves, word for word, into a private function
-- that takes the caller context (0058). The policy calls the function, and a
-- public can_* function lets the app ask the same question before it writes.
-- private.current_user_role() / current_partner_id() / current_*_id() become
-- (c).role / (c).partner_id / (c).*_id, and auth.uid() becomes (c).uid: the
-- same profile row, read once. Behaviour is unchanged; the SQL suites prove it.
--
-- The can_* functions are SECURITY INVOKER: they evaluate the caller's own
-- rights, read lineage under the caller's RLS exactly as the policies do, and
-- reveal nothing beyond a boolean the caller could learn by trying the insert.

-- ── profiles ──────────────────────────────────────────────────────────────
create function private.profile_insert_allowed(
  c private.caller_ctx,
  p_id uuid, p_role public.user_role,
  p_state uuid, p_lga uuid, p_ward uuid, p_pu uuid, p_partner uuid
) returns boolean language sql stable set search_path = '' as $$
  select coalesce((
    (c).role = any (array['super_admin','partner_admin','national_admin','state_admin','lg_admin','ward_admin','unit_coordinator']::public.user_role[])
    and ((c).role = 'super_admin' or private.role_rank(p_role) > private.role_rank((c).role))
    and ((c).role = 'super_admin' or p_role <> 'super_admin')
    and ((c).role = 'super_admin' or p_role <> 'partner_admin')
    and ((c).role = 'super_admin' or p_partner is not distinct from (c).partner_id)
    and private.profile_visible(c, p_id, p_state, p_lga, p_ward, p_pu, p_partner)
  ), false);
$$;

alter policy profiles_insert on public.profiles with check (
  private.profile_insert_allowed((select private.caller_ctx()), id, role, state_id, lga_id, ward_id, polling_unit_id, partner_id)
);

-- ── members ───────────────────────────────────────────────────────────────
create function private.member_insert_allowed(
  c private.caller_ctx,
  p_registered_by uuid,
  p_state uuid, p_lga uuid, p_ward uuid, p_pu uuid, p_partner uuid
) returns boolean language sql stable set search_path = '' as $$
  select coalesce((
    p_partner is not distinct from (c).partner_id
    and (
      ((c).role = 'leader' and p_registered_by = (c).uid and p_pu = (c).polling_unit_id)
      or ((c).role = any (array['super_admin','partner_admin','national_admin','state_admin','lg_admin','ward_admin','unit_coordinator']::public.user_role[])
        and ((c).role = any (array['super_admin','partner_admin','national_admin']::public.user_role[])
          or ((c).role = 'state_admin' and p_state = (c).state_id)
          or ((c).role = 'lg_admin' and p_lga = (c).lga_id)
          or ((c).role = 'ward_admin' and p_ward = (c).ward_id)
          or ((c).role = 'unit_coordinator' and p_pu = (c).polling_unit_id))
        and (p_registered_by = (c).uid
          or exists (select 1 from public.profiles p
                      where p.id = p_registered_by
                        and p.role = 'leader'
                        and p.polling_unit_id = p_pu
                        and p.partner_id is not distinct from p_partner)))
    )
  ), false);
$$;

alter policy members_insert on public.members with check (
  private.member_insert_allowed((select private.caller_ctx()), registered_by, state_id, lga_id, ward_id, polling_unit_id, partner_id)
);

-- ── wards ─────────────────────────────────────────────────────────────────
create function private.ward_insert_allowed(c private.caller_ctx, p_lga uuid)
returns boolean language sql stable set search_path = '' as $$
  select coalesce((
    (c).role in ('super_admin', 'national_admin', 'state_admin', 'lg_admin')
    and (
      (c).role in ('super_admin', 'national_admin')
      or exists (
        select 1 from public.lgas l
         where l.id = p_lga
           and ((c).role <> 'state_admin' or l.state_id = (c).state_id)
           and ((c).role <> 'lg_admin'    or l.id       = (c).lga_id))
    )
  ), false);
$$;

alter policy wards_insert on public.wards with check (
  private.ward_insert_allowed((select private.caller_ctx()), lga_id)
);

-- ── polling units ─────────────────────────────────────────────────────────
create function private.polling_unit_insert_allowed(c private.caller_ctx, p_ward uuid)
returns boolean language sql stable set search_path = '' as $$
  select coalesce((
    (c).role = any (array['super_admin','partner_admin','national_admin','state_admin','lg_admin','ward_admin','unit_coordinator']::public.user_role[])
    and ((c).role = any (array['super_admin','national_admin']::public.user_role[])
      or ((c).role = 'partner_admin'
        and exists (select 1 from public.wards w
                      join public.lgas l on l.id = w.lga_id
                      join public.partners pt on pt.id = (c).partner_id
                     where w.id = p_ward
                       and (pt.scope_state_id is null or l.state_id = pt.scope_state_id)))
      or ((c).role <> 'partner_admin'
        and exists (select 1 from public.wards w
                      join public.lgas l on l.id = w.lga_id
                     where w.id = p_ward
                       and ((c).role <> 'state_admin'      or l.state_id = (c).state_id)
                       and ((c).role <> 'lg_admin'         or w.lga_id   = (c).lga_id)
                       and ((c).role <> 'ward_admin'       or w.id       = (c).ward_id)
                       and ((c).role <> 'unit_coordinator' or w.id       = (c).ward_id))))
  ), false);
$$;

alter policy polling_units_insert on public.polling_units with check (
  private.polling_unit_insert_allowed((select private.caller_ctx()), ward_id)
);

-- ── what the app asks before it writes ────────────────────────────────────
-- Geography and partner default to null, so the app omits what a row leaves empty.
create function public.can_create_profile(
  p_role public.user_role,
  p_state uuid default null, p_lga uuid default null, p_ward uuid default null,
  p_pu uuid default null, p_partner uuid default null
) returns boolean language sql stable set search_path = '' as $$
  -- A fresh id: the row being proposed is never the caller's own.
  select private.profile_insert_allowed(private.caller_ctx(), gen_random_uuid(), p_role, p_state, p_lga, p_ward, p_pu, p_partner);
$$;

create function public.can_register_member(
  p_registered_by uuid, p_state uuid, p_lga uuid, p_ward uuid, p_pu uuid, p_partner uuid default null
) returns boolean language sql stable set search_path = '' as $$
  select private.member_insert_allowed(private.caller_ctx(), p_registered_by, p_state, p_lga, p_ward, p_pu, p_partner);
$$;

create function public.can_add_ward(p_lga uuid)
returns boolean language sql stable set search_path = '' as $$
  select private.ward_insert_allowed(private.caller_ctx(), p_lga);
$$;

create function public.can_add_polling_unit(p_ward uuid)
returns boolean language sql stable set search_path = '' as $$
  select private.polling_unit_insert_allowed(private.caller_ctx(), p_ward);
$$;

-- The policies call the private predicates as the querying role (0058 style).
grant execute on function private.profile_insert_allowed(private.caller_ctx, uuid, public.user_role, uuid, uuid, uuid, uuid, uuid) to authenticated;
grant execute on function private.member_insert_allowed(private.caller_ctx, uuid, uuid, uuid, uuid, uuid, uuid) to authenticated;
grant execute on function private.ward_insert_allowed(private.caller_ctx, uuid) to authenticated;
grant execute on function private.polling_unit_insert_allowed(private.caller_ctx, uuid) to authenticated;

revoke execute on function public.can_create_profile(public.user_role, uuid, uuid, uuid, uuid, uuid) from public, anon;
revoke execute on function public.can_register_member(uuid, uuid, uuid, uuid, uuid, uuid) from public, anon;
revoke execute on function public.can_add_ward(uuid) from public, anon;
revoke execute on function public.can_add_polling_unit(uuid) from public, anon;
grant execute on function public.can_create_profile(public.user_role, uuid, uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.can_register_member(uuid, uuid, uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.can_add_ward(uuid) to authenticated;
grant execute on function public.can_add_polling_unit(uuid) to authenticated;
