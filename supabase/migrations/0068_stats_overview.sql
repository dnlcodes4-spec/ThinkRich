-- 0068: count the statistics page's figures in the database.
--
-- Review finding F8. /app/stats fetched every visible member row and every
-- visible staff profile, on every load, and tallied them in JavaScript. Besides
-- the transfer, that was wrong past 1000 rows: PostgREST caps a response at
-- max_rows (1000), so once a national admin could see more than 1000 member
-- records the page would have under-counted without any error (production had
-- 909 on 2026-12-17). This returns the same figures as one small JSON value.
--
-- SECURITY INVOKER (the default), like 0059: it runs under the caller's RLS, so
-- each role gets exactly the scope the page had before (members_select,
-- profiles_select, the partner partition). The population and its formula are
-- the ones movement_total_in_scope() uses: live member records plus visible
-- staff with no visible live member record of their own.
--
-- p_level picks the geographic breakdown (the level below the caller, chosen by
-- the page); null means none. Growth is bucketed into the last 12 whole weeks
-- counted back from now() (index 0 = oldest), with everyone older in `prior`;
-- `as_of` is that now(), so the page labels the weeks from the same instant.

create function public.stats_overview(p_level text default null)
returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  result jsonb;
begin
  if p_level is not null and p_level not in ('state', 'lga', 'ward', 'polling_unit') then
    raise exception using errcode = '22023', message = 'stats_overview: unknown level ' || p_level;
  end if;

  with live as (
    select m.user_id, m.status, m.gender, m.created_at,
           m.state_id, m.lga_id, m.ward_id, m.polling_unit_id
    from public.members m
    where m.status <> 'deleted'
  ), staff as (
    select p.id, p.role, p.status, p.created_at,
           p.state_id, p.lga_id, p.ward_id, p.polling_unit_id
    from public.profiles p
    where p.role <> 'member'
  ), people as (
    select l.created_at, l.status = 'active' as active,
           case p_level when 'state' then l.state_id when 'lga' then l.lga_id
                        when 'ward' then l.ward_id when 'polling_unit' then l.polling_unit_id end as geo_id
    from live l
    union all
    select s.created_at, s.status = 'active',
           case p_level when 'state' then s.state_id when 'lga' then s.lga_id
                        when 'ward' then s.ward_id when 'polling_unit' then s.polling_unit_id end
    from staff s
    where not exists (select 1 from live l where l.user_id = s.id)
  ), aged as (
    select p.*, floor(extract(epoch from (now() - p.created_at)) / 604800)::int as w
    from people p
  ), geo as (
    select a.geo_id, count(*) as n from aged a where a.geo_id is not null group by a.geo_id
  )
  select jsonb_build_object(
    'as_of',  now(),
    'total',  (select count(*) from aged),
    'active', (select count(*) from aged where active),
    'new30',  (select count(*) from aged where now() - created_at <= interval '30 days'),
    'prior',  (select count(*) from aged where w >= 12),
    'weekly', (select jsonb_agg(coalesce(b.n, 0) order by i.i)
                 from generate_series(0, 11) as i(i)
                 left join (select w, count(*) as n from aged where w between 0 and 11 group by w) b
                   on b.w = 11 - i.i),
    'by_role', coalesce((select jsonb_object_agg(r.role, r.n)
                           from (select role, count(*) as n from staff group by role) r), '{}'::jsonb),
    'base_voters', (select count(*) from live l
                     where l.user_id is null
                        or not exists (select 1 from staff s where s.id = l.user_id)),
    'breakdown', coalesce((select jsonb_agg(jsonb_build_object('name', g.name, 'count', g.n)
                                            order by g.n desc, g.name)
                             from (select coalesce(
                                            case p_level
                                              when 'state' then (select x.name from public.states x where x.id = geo.geo_id)
                                              when 'lga' then (select x.name from public.lgas x where x.id = geo.geo_id)
                                              when 'ward' then (select x.name from public.wards x where x.id = geo.geo_id)
                                              when 'polling_unit' then (select x.name from public.polling_units x where x.id = geo.geo_id)
                                            end, 'Unknown') as name,
                                          geo.n
                                   from geo) g), '[]'::jsonb),
    -- Registered-voter health counts every visible record, removed ones too.
    'health', (select jsonb_build_object(
                 'active',  count(*) filter (where m.status = 'active'),
                 'frozen',  count(*) filter (where m.status = 'frozen'),
                 'deleted', count(*) filter (where m.status = 'deleted'))
               from public.members m),
    'gender', (select jsonb_build_object(
                 'male',    count(*) filter (where l.gender = 'male'),
                 'female',  count(*) filter (where l.gender = 'female'),
                 'unknown', count(*) filter (where l.gender is null))
               from live l)
  ) into result;

  return result;
end;
$$;

comment on function public.stats_overview(text) is
  'The /app/stats figures in one call, under the caller''s RLS (SECURITY INVOKER). '
  'Same population as movement_total_in_scope(). Review F8, 0068.';

revoke execute on function public.stats_overview(text) from public, anon;
grant execute on function public.stats_overview(text) to authenticated;
