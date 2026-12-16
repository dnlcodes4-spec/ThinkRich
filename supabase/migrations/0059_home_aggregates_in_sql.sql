-- 0059: count the home page's figures in the database instead of in the app.
--
-- Review finding F8, cause 2. movementTotal() (app/app/page.tsx) fetched every
-- visible staff id and every onboarded member's user_id to de-duplicate them in
-- JavaScript, and the national map fetched every member and staff row to tally
-- them by state, on every home page load. These functions return the same
-- numbers from one query each.
--
-- Both are SECURITY INVOKER (the default): they run under the caller's RLS, so
-- each role gets exactly the figure it got before, scoped by members_select and
-- profiles_select. The cross-partition national headline keeps using the
-- SECURITY DEFINER movement_member_count() (0050); these do not replace it.

-- Members in the caller's view, plus visible staff with no visible member record
-- of their own. Same formula as movementTotal() and movement_member_count().
create function public.movement_total_in_scope()
returns bigint
language sql stable set search_path = '' as $$
  select
    (select count(*) from public.members where status <> 'deleted')
  + (select count(*) from public.profiles p
       where p.role <> 'member'
         and not exists (
           select 1 from public.members m
           where m.user_id = p.id and m.status <> 'deleted'));
$$;

-- Per state: people (members plus staff without a member record, placed by their
-- assigned state) and leaders. Same tallies as the national map did in memory.
-- States with nobody still appear, with zeros.
create function public.movement_by_state()
returns table (state_id uuid, people bigint, leaders bigint)
language sql stable set search_path = '' as $$
  with m as (
    select state_id, count(*) as n from public.members
    where status <> 'deleted' and state_id is not null group by state_id
  ), s as (
    select p.state_id, count(*) as n from public.profiles p
    where p.role <> 'member' and p.state_id is not null
      and not exists (select 1 from public.members mm where mm.user_id = p.id and mm.status <> 'deleted')
    group by p.state_id
  ), l as (
    select state_id, count(*) as n from public.profiles
    where role = 'leader' and state_id is not null group by state_id
  )
  select st.id, coalesce(m.n, 0) + coalesce(s.n, 0), coalesce(l.n, 0)
  from public.states st
  left join m on m.state_id = st.id
  left join s on s.state_id = st.id
  left join l on l.state_id = st.id;
$$;

revoke execute on function public.movement_total_in_scope() from public, anon;
revoke execute on function public.movement_by_state() from public, anon;
grant execute on function public.movement_total_in_scope() to authenticated;
grant execute on function public.movement_by_state() to authenticated;
