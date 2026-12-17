-- Review F8 [migration 0068]: stats_overview() counts the /app/stats figures in
-- the database, under the caller's RLS.
--
--   1. A state admin gets exact figures for its own fixture state: total,
--      active, growth buckets, makeup, LGA breakdown, health and gender.
--   2. For every fixture role the total equals movement_total_in_scope(), the
--      dashboard's headline, so the two pages cannot disagree.
--   3. An unknown level is refused (22023); anon cannot call it.
-- Production holds real data, so national-scope figures are checked by parity,
-- not by fixed numbers. One transaction, rolled back.

begin;

insert into auth.users (id, instance_id, aud, role, email) values
  ('d0000000-0000-4000-8000-0000000057a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','st-sa@test.dev'),
  ('d0000000-0000-4000-8000-0000000057a2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','st-lead@test.dev'),
  ('d0000000-0000-4000-8000-0000000057a3','00000000-0000-0000-0000-000000000000','authenticated','authenticated','st-su@test.dev'),
  ('d0000000-0000-4000-8000-0000000057a4','00000000-0000-0000-0000-000000000000','authenticated','authenticated','st-na@test.dev');

-- S > L1 > W1 > PU1, and L2 > W2 > PU2
insert into public.states (id, name, code, is_active) values
  ('d1000000-0000-4000-8000-0000000057a1','StStateOne','ST1', true);
insert into public.lgas (id, state_id, name, code) values
  ('d2000000-0000-4000-8000-0000000057a1','d1000000-0000-4000-8000-0000000057a1','StLgaOne','STL1'),
  ('d2000000-0000-4000-8000-0000000057a2','d1000000-0000-4000-8000-0000000057a1','StLgaTwo','STL2');
insert into public.wards (id, lga_id, name) values
  ('d3000000-0000-4000-8000-0000000057a1','d2000000-0000-4000-8000-0000000057a1','StWardOne'),
  ('d3000000-0000-4000-8000-0000000057a2','d2000000-0000-4000-8000-0000000057a2','StWardTwo');
insert into public.polling_units (id, ward_id, name) values
  ('d4000000-0000-4000-8000-0000000057a1','d3000000-0000-4000-8000-0000000057a1','StPuOne'),
  ('d4000000-0000-4000-8000-0000000057a2','d3000000-0000-4000-8000-0000000057a2','StPuTwo');

insert into public.voter_ids (vin) values
  ('STVINSTATEADMIN0001'),('STVINLEADER00000001'),
  ('STVINMEMBERA0000001'),('STVINMEMBERB0000001'),('STVINMEMBERC0000001'),('STVINMEMBERD0000001');

-- Staff: a state admin (no LGA) and a leader in L1, neither with a member record.
insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, vin_id, status) values
  ('d0000000-0000-4000-8000-0000000057a1','state_admin','St Admin','d1000000-0000-4000-8000-0000000057a1',null,null,null,null,'STVINSTATEADMIN0001','active'),
  ('d0000000-0000-4000-8000-0000000057a2','leader','St Leader','d1000000-0000-4000-8000-0000000057a1','d2000000-0000-4000-8000-0000000057a1','d3000000-0000-4000-8000-0000000057a1','d4000000-0000-4000-8000-0000000057a1',null,'STVINLEADER00000001','active');
insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, status) values
  ('d0000000-0000-4000-8000-0000000057a3','super_admin','St Super',null,null,null,null,null,'inactive'),
  ('d0000000-0000-4000-8000-0000000057a4','national_admin','St National',null,null,null,null,null,'inactive');

-- Members, none with a login:
--   A active, L1, male, joined now          -> this week
--   B frozen, L1, female, joined 20 days ago -> two weeks back, inside 30 days
--   C active, L2, no gender, joined 100 days ago -> before the 12 weeks
--   D removed, L2                            -> health only
insert into public.members
  (id, registered_by, user_id, state_id, lga_id, ward_id, polling_unit_id, partner_id, full_name, date_of_birth, nin, vin_id, email, gender, status) values
  ('df000000-0000-4000-8000-0000000057a1','d0000000-0000-4000-8000-0000000057a2',null,'d1000000-0000-4000-8000-0000000057a1','d2000000-0000-4000-8000-0000000057a1','d3000000-0000-4000-8000-0000000057a1','d4000000-0000-4000-8000-0000000057a1',null,'St Member A','1990-01-01','STNINA00001','STVINMEMBERA0000001','st-a@test.dev','male','active'),
  ('df000000-0000-4000-8000-0000000057a2','d0000000-0000-4000-8000-0000000057a2',null,'d1000000-0000-4000-8000-0000000057a1','d2000000-0000-4000-8000-0000000057a1','d3000000-0000-4000-8000-0000000057a1','d4000000-0000-4000-8000-0000000057a1',null,'St Member B','1990-01-01','STNINB00001','STVINMEMBERB0000001','st-b@test.dev','female','active'),
  ('df000000-0000-4000-8000-0000000057a3','d0000000-0000-4000-8000-0000000057a2',null,'d1000000-0000-4000-8000-0000000057a1','d2000000-0000-4000-8000-0000000057a2','d3000000-0000-4000-8000-0000000057a2','d4000000-0000-4000-8000-0000000057a2',null,'St Member C','1990-01-01','STNINC00001','STVINMEMBERC0000001','st-c@test.dev',null,'active'),
  ('df000000-0000-4000-8000-0000000057a4','d0000000-0000-4000-8000-0000000057a2',null,'d1000000-0000-4000-8000-0000000057a1','d2000000-0000-4000-8000-0000000057a2','d3000000-0000-4000-8000-0000000057a2','d4000000-0000-4000-8000-0000000057a2',null,'St Member D','1990-01-01','STNIND00001','STVINMEMBERD0000001','st-d@test.dev',null,'active');
update public.members set status = 'frozen' where id in ('df000000-0000-4000-8000-0000000057a2','df000000-0000-4000-8000-0000000057a4');
update public.members set status = 'deleted' where id = 'df000000-0000-4000-8000-0000000057a4';
update public.members set created_at = now() - interval '20 days' where id = 'df000000-0000-4000-8000-0000000057a2';
update public.members set created_at = now() - interval '100 days' where id = 'df000000-0000-4000-8000-0000000057a3';

create or replace function pg_temp.as_user(sub text) returns void language plpgsql as $$
begin
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims', json_build_object('sub', sub)::text, true);
end $$;

do $$
declare
  s jsonb; t bigint; ok boolean; who text;
begin
  -- ═════ 1. exact figures for the state admin ═════
  perform pg_temp.as_user('d0000000-0000-4000-8000-0000000057a1');
  s := public.stats_overview('lga');

  -- everyone: A, B, C (live members) + the admin and the leader (staff, no record)
  if (s->>'total')::int <> 5 then raise exception '1: total %, expected 5 (%)', s->>'total', s; end if;
  if (s->>'active')::int <> 4 then raise exception '1: active %, expected 4', s->>'active'; end if;
  if (s->>'new30')::int <> 4 then raise exception '1: new30 %, expected 4', s->>'new30'; end if;
  if (s->>'prior')::int <> 1 then raise exception '1: prior %, expected 1', s->>'prior'; end if;
  if s->'weekly' <> '[0,0,0,0,0,0,0,0,0,1,0,3]'::jsonb then raise exception '1: weekly %', s->'weekly'; end if;
  if s->'by_role' <> '{"leader":1,"state_admin":1}'::jsonb then raise exception '1: by_role %', s->'by_role'; end if;
  if (s->>'base_voters')::int <> 3 then raise exception '1: base_voters %', s->>'base_voters'; end if;
  if s->'breakdown' <> '[{"name":"StLgaOne","count":3},{"name":"StLgaTwo","count":1}]'::jsonb then
    raise exception '1: breakdown %', s->'breakdown';
  end if;
  if s->'health' <> '{"active":2,"frozen":1,"deleted":1}'::jsonb then raise exception '1: health %', s->'health'; end if;
  if s->'gender' <> '{"male":1,"female":1,"unknown":1}'::jsonb then raise exception '1: gender %', s->'gender'; end if;
  if (s->>'as_of')::timestamptz is distinct from now() then raise exception '1: as_of is not now()'; end if;

  -- No level, no breakdown.
  s := public.stats_overview();
  if s->'breakdown' <> '[]'::jsonb then raise exception '1: breakdown without a level %', s->'breakdown'; end if;
  reset role;

  -- ═════ 2. the total matches the dashboard headline for every role ═════
  foreach who in array array[
    'd0000000-0000-4000-8000-0000000057a1',  -- state admin
    'd0000000-0000-4000-8000-0000000057a2',  -- leader
    'd0000000-0000-4000-8000-0000000057a3',  -- super admin
    'd0000000-0000-4000-8000-0000000057a4'   -- national admin
  ] loop
    perform pg_temp.as_user(who);
    s := public.stats_overview('state');
    t := public.movement_total_in_scope();
    if (s->>'total')::bigint <> t then
      raise exception '2: % total % differs from movement_total_in_scope %', who, s->>'total', t;
    end if;
    -- Everyone with a state is in exactly one bar.
    if (select coalesce(sum((b->>'count')::bigint), 0) from jsonb_array_elements(s->'breakdown') b) > t then
      raise exception '2: % breakdown sums past the total', who;
    end if;
    reset role;
  end loop;

  -- ═════ 3. refusals ═════
  perform pg_temp.as_user('d0000000-0000-4000-8000-0000000057a1');
  ok := false;
  begin perform public.stats_overview('country');
  exception when sqlstate '22023' then ok := true; end;
  if not ok then raise exception '3: unknown level accepted'; end if;
  reset role;

  if has_function_privilege('anon', 'public.stats_overview(text)', 'execute') then
    raise exception '3: anon can call stats_overview';
  end if;

  raise notice 'stats_overview_test: all checks passed';
end $$;

rollback;
