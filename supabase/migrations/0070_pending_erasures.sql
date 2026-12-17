-- 0070: deleting a member's photo and login is retried until it succeeds.
--
-- delete_member() (0063, 0064) erases the member in one transaction and hands
-- the app two things only it can remove after the commit: the passport photo
-- in Storage and the Auth login. If either call failed, the app logged it and
-- nothing tried again, so a removed member could keep a photo or a login with
-- no profile (review F1/F2 follow-up).
--
-- Now delete_member() also writes both to private.pending_erasures in the same
-- transaction, so they cannot be lost. The app drains the queue right after
-- each deletion and once a day from a cron route; each item is retried with a
-- growing wait (2, 4, 8 ... minutes) and given up after 8 attempts, which the
-- log reports. Only the service role can read or settle the queue.

create table private.pending_erasures (
  id              bigint generated always as identity primary key,
  kind            text not null check (kind in ('photo', 'auth_user')),
  ref             text not null,
  member_id       uuid not null,
  created_at      timestamptz not null default now(),
  attempts        int not null default 0,
  last_attempt_at timestamptz,
  last_error      text,
  unique (kind, ref)
);

comment on table private.pending_erasures is
  'Storage photos and Auth logins of deleted members still to be removed. Written by delete_member(), drained by the app (lib/erasure.ts). 0070.';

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

  update public.members
     set status = 'deleted', deleted_at = now(), full_name = '(deleted)',
         nin = null, vin_id = null, email = null, date_of_birth = null,
         account_number = null, account_name = null, bank_name = null,
         passport_photo_url = null, user_id = null
   where id = m.id;

  if m.user_id is not null then
    select * into lp from public.profiles where id = m.user_id;
    remove_login := found and lp.role = 'member'
      and private.profile_visible(c, lp.id, lp.state_id, lp.lga_id, lp.ward_id, lp.polling_unit_id, lp.partner_id);
    if remove_login then
      delete from public.profiles where id = m.user_id;
    end if;
  end if;

  if m.vin_id is not null
     and not exists (select 1 from public.members where vin_id = m.vin_id)
     and not exists (select 1 from public.profiles where vin_id = m.vin_id) then
    delete from public.voter_ids where vin = m.vin_id;
  end if;

  update public.opt_out_requests
     set status = 'deleted', resolved_at = now(), resolved_by = (select auth.uid())
   where id = req.id;

  -- What only the app can remove, recorded in the same transaction (0070).
  if m.passport_photo_url is not null then
    insert into private.pending_erasures (kind, ref, member_id)
    values ('photo', m.passport_photo_url, m.id)
    on conflict (kind, ref) do nothing;
  end if;
  if remove_login then
    insert into private.pending_erasures (kind, ref, member_id)
    values ('auth_user', m.user_id::text, m.id)
    on conflict (kind, ref) do nothing;
  end if;

  return query select m.full_name, m.passport_photo_url,
    case when remove_login then m.user_id end;
end;
$$;

-- Items whose wait has passed, oldest first. Waits double per attempt.
create function public.erasures_due(p_limit int default 20)
returns table (id bigint, kind text, ref text, member_id uuid, attempts int)
language sql stable security definer set search_path = '' as $$
  select e.id, e.kind, e.ref, e.member_id, e.attempts
    from private.pending_erasures e
   where e.attempts < 8
     and (e.last_attempt_at is null
          or e.last_attempt_at < now() - make_interval(mins => (2 ^ e.attempts)::int))
   order by e.id
   limit greatest(1, least(p_limit, 100));
$$;

-- Settle one item: done (p_error null) removes it; a failure counts an attempt.
-- Returns the attempts made so far (0 when done), so the app can log a give-up.
create function public.erasure_result(p_id bigint, p_error text default null)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  if p_error is null then
    delete from private.pending_erasures where id = p_id;
    return 0;
  end if;
  update private.pending_erasures
     set attempts = attempts + 1, last_attempt_at = now(), last_error = left(p_error, 500)
   where id = p_id
  returning attempts into n;
  return coalesce(n, 0);
end;
$$;

revoke execute on function public.erasures_due(int) from public, anon, authenticated;
revoke execute on function public.erasure_result(bigint, text) from public, anon, authenticated;
grant execute on function public.erasures_due(int) to service_role;
grant execute on function public.erasure_result(bigint, text) to service_role;
