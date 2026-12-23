-- 0071: complete person erasure (CR-0032, ADR-0021).
--
-- delete_member() (0063) ANONYMISES a voter: it nulls PII but keeps a tombstone
-- (membership number + geography) so counts stay intact. That is the right default.
-- But a genuine data-subject-deletion request ("remove this person entirely") needs
-- a true hard delete of the whole person: their membership, their staff profile and
-- login, their voter id, and their activity-log entries. Before this, that could
-- only be done with raw SQL against production.
--
-- erase_person() is that operation, and it is deliberately narrow:
--   * SUPER ADMIN ONLY (ADR-0021). Lower tiers cannot erase.
--   * It REFUSES while the person still leads other voters (those would be orphaned;
--     reassign them first, the same rule the registered_by RESTRICT enforces).
--   * It SNAPSHOTS every row it is about to delete into private.erased_persons first,
--     so an accidental erasure is recoverable.
--   * It records a NAME-FREE audit entry (the erasure itself must not re-introduce
--     the PII it just removed).
--   * The out-of-Postgres deletions (Storage photo, Auth login) are queued into
--     private.pending_erasures (0070) and drained by the app (lib/erasure.ts), the
--     same backstop delete_member uses.

create table if not exists private.erased_persons (
  id         uuid primary key default gen_random_uuid(),
  member_id  uuid not null,
  erased_at  timestamptz not null default now(),
  erased_by  uuid,
  snapshot   jsonb not null
);
-- Bounded retention: the snapshot exists only to undo a mistake. After the window
-- it is purged, so the erasure becomes truly complete and PII is not retained
-- indefinitely (security review). Added separately so re-running is a no-op.
alter table private.erased_persons
  add column if not exists expires_at timestamptz not null default (now() + interval '30 days');
comment on table private.erased_persons is
  'Pre-delete snapshots of people removed by erase_person() (CR-0032/ADR-0021), kept so an '
  'accidental erasure can be restored, then purged after expires_at (30 days). Private schema: '
  'service role only, never exposed via the API.';

create or replace function public.erase_person(p_member uuid)
returns text -- the erased person's name, for the operator's confirmation only
language plpgsql security definer set search_path = '' as $$
declare
  m public.members%rowtype;
  p public.profiles%rowtype;
  v_vin text;
  v_snapshot uuid;
begin
  -- Super admin only (ADR-0021).
  if (select private.current_user_role()) is distinct from 'super_admin' then
    raise exception 'only a super admin may erase a person' using errcode = '42501';
  end if;

  -- Locks the member and checks it is in the caller's scope (a super admin is
  -- unscoped) and that the caller may manage memberships.
  m := private.lock_member_for_staff(p_member);

  -- Never erase yourself: it would delete the account running this call.
  if m.user_id is not null and m.user_id = (select auth.uid()) then
    raise exception 'you cannot erase your own account' using errcode = 'P0001';
  end if;

  -- The person's staff profile + login, if they have one.
  if m.user_id is not null then
    select * into p from public.profiles where id = m.user_id;
  end if;

  -- Never erase another owner directly: a super admin is too privileged to remove
  -- in one irreversible step. Demote them through role management first, then erase.
  if p.role = 'super_admin' then
    raise exception 'cannot erase a super admin; demote them first' using errcode = 'P0001';
  end if;

  -- Refuse while they still lead other voters.
  if m.user_id is not null and exists (
    select 1 from public.members
    where registered_by = m.user_id and id <> m.id and status <> 'deleted'
  ) then
    raise exception 'this person still holds other voters; reassign them first'
      using errcode = 'P0001';
  end if;

  v_vin := m.vin_id;

  -- Snapshot everything first (recovery path).
  insert into private.erased_persons (member_id, erased_by, snapshot)
  values (
    m.id,
    (select auth.uid()),
    jsonb_build_object(
      'member', to_jsonb(m),
      'profile', case when m.user_id is not null then to_jsonb(p) else null end,
      'voter_id', (select to_jsonb(v) from public.voter_ids v where v.vin = v_vin),
      'activity', (
        select jsonb_agg(to_jsonb(a)) from public.activity_log a
         where a.actor_id = m.user_id or a.subject_id in (m.id, m.user_id)
      ),
      'auth_email', (select u.email from auth.users u where u.id = m.user_id)
    )
  )
  returning id into v_snapshot;

  -- Queue the out-of-Postgres deletions for the app to drain (0070).
  if m.passport_photo_url is not null then
    insert into private.pending_erasures (kind, ref, member_id)
    values ('photo', m.passport_photo_url, m.id)
    on conflict (kind, ref) do nothing;
  end if;
  if m.user_id is not null then
    insert into private.pending_erasures (kind, ref, member_id)
    values ('auth_user', m.user_id::text, m.id)
    on conflict (kind, ref) do nothing;
  end if;

  -- Hard delete every trace in Postgres. Order respects the RESTRICT FKs: the
  -- activity rows, then the member (cascades its opt-out / change requests), then
  -- the profile (cascades leader_kym_codes), then the now-unreferenced voter id.
  delete from public.activity_log
   where actor_id = m.user_id or subject_id in (m.id, m.user_id);
  delete from public.members where id = m.id;
  if m.user_id is not null then
    delete from public.profiles where id = m.user_id;
  end if;
  if v_vin is not null
     and not exists (select 1 from public.members where vin_id = v_vin)
     and not exists (select 1 from public.profiles where vin_id = v_vin) then
    delete from public.voter_ids where vin = v_vin;
  end if;

  -- Name-free audit: record that an erasure happened, never the erased PII.
  insert into public.activity_log (actor_id, actor_name, actor_role, action, summary, subject_type, subject_id, state_id)
  values (
    (select auth.uid()),
    coalesce((select full_name from public.profiles where id = (select auth.uid())), 'A super admin'),
    (select private.current_user_role()),
    'account.deleted',
    'Permanently erased a person and all their records',
    'erasure',
    v_snapshot, -- links the audit to the recovery snapshot without naming the person
    m.state_id
  );

  return m.full_name;
end;
$$;

revoke execute on function public.erase_person(uuid) from public, anon;
grant execute on function public.erase_person(uuid) to authenticated;

-- Purge expired recovery snapshots. Called by the daily erasure cron (service role).
create or replace function public.purge_expired_erasure_snapshots()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from private.erased_persons where expires_at < now();
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.purge_expired_erasure_snapshots() from public, anon, authenticated;
grant execute on function public.purge_expired_erasure_snapshots() to service_role;
