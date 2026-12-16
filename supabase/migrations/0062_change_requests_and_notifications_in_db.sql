-- 0062: change requests and notification read-state are authorized in the
-- database, and a review is one transaction.
--
-- Review findings F1 and F2 (docs/architecture/reviews/2026-12-15-architecture-review.md).
--
-- Before: both workflows checked role and scope in TypeScript and then wrote
-- with the service role, which skips RLS. Reviewing a correction was two
-- separate writes (apply the value, then mark the request) with no "still
-- pending" guard, so two reviewers could both act on one request, and a crash
-- between the writes left a value applied to a request still marked pending.
--
-- After:
--   * notifications: a user may set read_at on their own rows, and nothing
--     else (column-level UPDATE grant plus an own-row policy). The app no longer
--     needs the service role to mark notifications read.
--   * submit_change_request(): the member is derived from auth.uid() inside the
--     function, so nobody can file a request for someone else.
--   * review_change_request(): role and scope are checked with the SAME
--     predicate as change_requests_select (private.member_visible), the row is
--     locked, it must still be pending, and the value and the decision are
--     written together or not at all.
-- Notifications and the activity log stay in the app: they are side effects,
-- not authority.

-- ─────────── notifications: own rows, read_at only ───────────
revoke update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy notifications_mark_read on public.notifications for update
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ─────────── submit ───────────
-- SECURITY DEFINER because members have no insert policy on change_requests;
-- the function itself is the policy: own active member row only.
create function public.submit_change_request(p_field text, p_new_value text, p_reason text default null)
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

-- ─────────── review ───────────
create function public.review_change_request(p_request uuid, p_decision text)
returns table (member_id uuid, field text, member_user_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  c private.caller_ctx := private.caller_ctx();
  r public.change_requests%rowtype;
  m public.members%rowtype;
begin
  if p_decision not in ('approve', 'reject') then
    raise exception 'decision must be approve or reject' using errcode = '22023';
  end if;
  -- Who may review: the same roles the app allowed (national tier, partner
  -- admin, state admin), each only inside their own scope.
  if c.role is null or c.role not in ('super_admin', 'national_admin', 'partner_admin', 'state_admin') then
    raise exception 'role cannot review corrections' using errcode = '42501';
  end if;

  -- Lock the request so a second reviewer waits, then sees it is no longer pending.
  select * into r from public.change_requests where id = p_request for update;
  if not found or r.status <> 'pending' then
    raise exception 'request is not pending' using errcode = 'P0002';
  end if;

  -- NO KEY UPDATE: the key does not change, so a concurrent submit (an FK
  -- insert, which takes KEY SHARE) for this member is not blocked.
  select * into m from public.members where id = r.member_id for no key update;
  if not private.member_visible(c, m.state_id, m.lga_id, m.ward_id, m.polling_unit_id, m.registered_by, m.user_id, m.partner_id) then
    raise exception 'request is outside your scope' using errcode = '42501';
  end if;

  -- Never write corrected details onto a member deleted after filing.
  if p_decision = 'approve' and m.status = 'deleted' then
    raise exception 'member has been deleted' using errcode = 'P0002';
  end if;

  if p_decision = 'approve' then
    -- One branch per correctable field (the same list as the check constraint).
    -- Triggers and constraints on members still apply (minimum age, unique email).
    if r.field = 'full_name' then
      update public.members set full_name = r.new_value where id = m.id;
    elsif r.field = 'date_of_birth' then
      update public.members set date_of_birth = r.new_value::date where id = m.id;
    elsif r.field = 'email' then
      update public.members set email = lower(r.new_value) where id = m.id;
    elsif r.field = 'account_number' then
      update public.members set account_number = r.new_value where id = m.id;
    elsif r.field = 'account_name' then
      update public.members set account_name = r.new_value where id = m.id;
    elsif r.field = 'bank_name' then
      update public.members set bank_name = r.new_value where id = m.id;
    else
      raise exception 'field % cannot be applied', r.field using errcode = '22023';
    end if;
  end if;

  update public.change_requests
     set status = case when p_decision = 'approve' then 'approved' else 'rejected' end::public.change_request_status,
         reviewed_by = c.uid,
         reviewed_at = now()
   where id = r.id;

  return query select m.id, r.field, m.user_id;
end;
$$;

revoke execute on function public.submit_change_request(text, text, text) from public, anon;
revoke execute on function public.review_change_request(uuid, text) from public, anon;
grant execute on function public.submit_change_request(text, text, text) to authenticated;
grant execute on function public.review_change_request(uuid, text) to authenticated;
