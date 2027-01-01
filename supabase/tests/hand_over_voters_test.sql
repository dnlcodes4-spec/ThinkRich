-- Handing voters over (0072, CR-0035): who may do it, who may receive them, and
-- that an account with voters can be deleted afterwards. ROLLS BACK.

begin;

create or replace function pg_temp.as_user(uid text)
returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end;
$$;

create or replace function pg_temp.check(cond boolean, label text)
returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FAIL: %', label; end if;
end;
$$;

insert into auth.users (id, instance_id, aud, role, email) values
  ('e0000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','hv1@test.dev'),
  ('e0000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','hv2@test.dev'),
  ('e0000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','hv3@test.dev'),
  ('e0000000-0000-4000-8000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','hv4@test.dev'),
  ('e0000000-0000-4000-8000-000000000005','00000000-0000-0000-0000-000000000000','authenticated','authenticated','hv5@test.dev'),
  ('e0000000-0000-4000-8000-000000000006','00000000-0000-0000-0000-000000000000','authenticated','authenticated','hv6@test.dev'),
  ('e0000000-0000-4000-8000-000000000007','00000000-0000-0000-0000-000000000000','authenticated','authenticated','hv7@test.dev'),
  ('e0000000-0000-4000-8000-000000000008','00000000-0000-0000-0000-000000000000','authenticated','authenticated','hv8@test.dev'),
  ('e0000000-0000-4000-8000-000000000009','00000000-0000-0000-0000-000000000000','authenticated','authenticated','hv9@test.dev');

insert into public.states (id, name, code, is_active) values ('a0000000-0000-4000-8000-000000000001','HVState','HV',true);
insert into public.lgas (id, state_id, name, code) values ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','HVLga','HV1'),('b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001','HVFar','HV2');
insert into public.wards (id, lga_id, name) values ('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','HVWard'),('c0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000002','HVFarWard');
insert into public.polling_units (id, ward_id, name) values ('d0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','HVPU'),('d0000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000002','HVFarPU');
insert into public.partners (id, name, code, kind, status, created_by) values ('f0000000-0000-4000-8000-000000000001','HV Partner','HVP','political','active','e0000000-0000-4000-8000-000000000009');

insert into public.voter_ids (vin) values ('HV00000000000000001'), ('HV00000000000000002'), ('HV00000000000000003'), ('HV00000000000000004'), ('HV00000000000000005'), ('HV00000000000000006'), ('HV00000000000000007'), ('HV00000000000000008'), ('HV00000000000000009'), ('HV00000000000000021'), ('HV00000000000000022'), ('HV00000000000000023');
insert into public.profiles (id, role, full_name, vin_id, state_id, lga_id, ward_id, polling_unit_id, partner_id, status) values
  ('e0000000-0000-4000-8000-000000000001','lg_admin','HV Lga','HV00000000000000001','a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001',null,null,null,'active'),
  ('e0000000-0000-4000-8000-000000000002','leader','HV Leaving','HV00000000000000002','a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001',null,'active'),
  ('e0000000-0000-4000-8000-000000000003','leader','HV Keeper','HV00000000000000003','a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001',null,'active'),
  ('e0000000-0000-4000-8000-000000000004','leader','HV Paused','HV00000000000000004','a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001',null,'inactive'),
  ('e0000000-0000-4000-8000-000000000005','leader','HV Far','HV00000000000000005','a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000002','d0000000-0000-4000-8000-000000000002',null,'active'),
  ('e0000000-0000-4000-8000-000000000006','lg_admin','HV Peer','HV00000000000000006','a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001',null,null,null,'active'),
  ('e0000000-0000-4000-8000-000000000007','member','HV Member',null,'a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001',null,'active'),
  ('e0000000-0000-4000-8000-000000000008','leader','HV Partner','HV00000000000000008','a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000001','active'),
  ('e0000000-0000-4000-8000-000000000009','super_admin','HV Super','HV00000000000000009',null,null,null,null,null,'active');

-- Two voters, one of them removed since, and the leader's own membership.
insert into public.members (id, registered_by, user_id, full_name, date_of_birth, nin, vin_id, phone, state_id, lga_id, ward_id, polling_unit_id) values
  ('e0000000-0000-4000-8000-000000000021','e0000000-0000-4000-8000-000000000002',null,'HV Voter 1','1990-01-01','99900000021','HV00000000000000021','+2348030000010','a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001'),
  ('e0000000-0000-4000-8000-000000000022','e0000000-0000-4000-8000-000000000002',null,'HV Voter 2','1990-01-01','99900000022','HV00000000000000022','+2348030000020','a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001'),
  ('e0000000-0000-4000-8000-000000000023','e0000000-0000-4000-8000-000000000002','e0000000-0000-4000-8000-000000000002','HV Voter 3','1990-01-01','99900000023','HV00000000000000023','+2348030000030','a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001');
-- One of them has since moved to a partner (0056), and was removed later.
select set_config('app.partition_move', 'on', true);
update public.members set partner_id = 'f0000000-0000-4000-8000-000000000001' where id = 'e0000000-0000-4000-8000-000000000022';
select set_config('app.partition_move', 'off', true);
update public.members set status = 'frozen' where id = 'e0000000-0000-4000-8000-000000000022';
update public.members set status = 'deleted' where id = 'e0000000-0000-4000-8000-000000000022';

create or replace function pg_temp.refused(uid text, p_from text, p_to text, want text, label text)
returns void language plpgsql as $$
declare got text := 'nothing';
begin
  perform pg_temp.as_user(uid);
  begin
    perform public.hand_over_voters(p_from::uuid, p_to::uuid);
  exception when others then got := sqlstate; end;
  perform set_config('role', 'none', true);
  if got is distinct from want then raise exception 'FAIL: % (got %)', label, got; end if;
end;
$$;

-- ─────────── who may not do it ───────────
select pg_temp.refused('e0000000-0000-4000-8000-000000000003','e0000000-0000-4000-8000-000000000002','e0000000-0000-4000-8000-000000000003','42501','a leader cannot take another leader''s voters');
select pg_temp.refused('e0000000-0000-4000-8000-000000000007','e0000000-0000-4000-8000-000000000002','e0000000-0000-4000-8000-000000000003','42501','a member cannot move voters');
select pg_temp.refused('e0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000006','e0000000-0000-4000-8000-000000000003','42501','a coordinator cannot move the voters of someone at their own rank');
select pg_temp.refused('e0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000003','42501','nobody moves their own voters with this');
select pg_temp.refused('e0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000005','e0000000-0000-4000-8000-000000000003','42501','a coordinator cannot reach outside their LGA');
select pg_temp.refused('e0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000008','e0000000-0000-4000-8000-000000000003','42501','core staff cannot reach into a partner organisation');

-- ─────────── who may not receive them ───────────
select pg_temp.refused('e0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000002','e0000000-0000-4000-8000-000000000004','P0002','a paused person cannot receive voters');
select pg_temp.refused('e0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000002','e0000000-0000-4000-8000-000000000007','P0002','a member cannot receive voters');
select pg_temp.refused('e0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000002','e0000000-0000-4000-8000-000000000005','P0002','someone outside the caller''s area cannot receive voters');
select pg_temp.refused('e0000000-0000-4000-8000-000000000009','e0000000-0000-4000-8000-000000000002','e0000000-0000-4000-8000-000000000008','P0002','voters do not cross into a partner organisation');
select pg_temp.refused('e0000000-0000-4000-8000-000000000009','e0000000-0000-4000-8000-000000000008','e0000000-0000-4000-8000-000000000003','P0002','a partner''s voters do not cross out');
select pg_temp.refused('e0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000002','e0000000-0000-4000-8000-000000000002','22023','voters cannot be moved to the person who has them');

do $$
begin
  begin
    delete from public.profiles where id = 'e0000000-0000-4000-8000-000000000002';
    raise exception 'FAIL: an account with voters was deleted';
  exception when foreign_key_violation then null; end;
end;
$$;

-- ─────────── voters outside the caller's own area ───────────
-- A leader sees whoever is registered under them, so the LGA Coordinator may not
-- give a leader a voter who lives in another LGA. They may take that voter
-- themselves, and still cannot see them: a coordinator sees by area.
savepoint outside;
update public.members set state_id = 'a0000000-0000-4000-8000-000000000001', lga_id = 'b0000000-0000-4000-8000-000000000002', ward_id = 'c0000000-0000-4000-8000-000000000002', polling_unit_id = 'd0000000-0000-4000-8000-000000000002'
 where id = 'e0000000-0000-4000-8000-000000000021';
select pg_temp.check((select lga_id = 'b0000000-0000-4000-8000-000000000002' from public.members where id = 'e0000000-0000-4000-8000-000000000021'), 'setup: the voter lives in the far LGA');
select pg_temp.refused('e0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000002','e0000000-0000-4000-8000-000000000003','P0002','a leader is not given voters the caller cannot see');
update public.profiles set role = 'unit_coordinator' where id = 'e0000000-0000-4000-8000-000000000003';
select pg_temp.refused('e0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000002','e0000000-0000-4000-8000-000000000003','P0002','nor is a coordinator the caller could make a leader afterwards');
update public.profiles set role = 'leader' where id = 'e0000000-0000-4000-8000-000000000003';
select pg_temp.as_user('e0000000-0000-4000-8000-000000000001');
select pg_temp.check(public.hand_over_voters('e0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001') = 3, 'the caller may take them');
select pg_temp.check((select count(*) from public.members where id = 'e0000000-0000-4000-8000-000000000021') = 0, 'and still cannot see the one outside their area');
rollback to savepoint outside;
select pg_temp.as_user('e0000000-0000-4000-8000-000000000009');
select pg_temp.check(public.hand_over_voters('e0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000003') = 3, 'someone who sees them all may give them to a leader');
rollback to savepoint outside;

-- ─────────── the hand-over ───────────
select pg_temp.as_user('e0000000-0000-4000-8000-000000000001');
select pg_temp.check(public.hand_over_voters('e0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000003') = 3,
  'every record moves: the voter, the removed one and their own membership');
reset role;
select pg_temp.check((select count(*) from public.members where registered_by = 'e0000000-0000-4000-8000-000000000003') = 3, 'the keeper has them');
select pg_temp.check(
  (select full_name = 'HV Voter 1' and status = 'active' and polling_unit_id = 'd0000000-0000-4000-8000-000000000001' from public.members where id = 'e0000000-0000-4000-8000-000000000021'),
  'nothing else about a voter changes');
select pg_temp.as_user('e0000000-0000-4000-8000-000000000003');
select pg_temp.check((select count(*) from public.members where id = 'e0000000-0000-4000-8000-000000000021') = 1, 'the keeper can see their new voter');
reset role;

select pg_temp.as_user('e0000000-0000-4000-8000-000000000001');
select pg_temp.check(public.hand_over_voters('e0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001') = 3, 'the caller may take them');
reset role;

delete from auth.users where id = 'e0000000-0000-4000-8000-000000000002';
select pg_temp.check(not exists (select 1 from public.profiles where id = 'e0000000-0000-4000-8000-000000000002'), 'the account can be deleted afterwards');
select pg_temp.check((select user_id is null and registered_by = 'e0000000-0000-4000-8000-000000000001' from public.members where id = 'e0000000-0000-4000-8000-000000000023'),
  'the leader''s own membership stays, without a login');

select pg_temp.check(not has_function_privilege('anon', 'public.hand_over_voters(uuid, uuid)', 'execute'), 'signed-out visitors cannot call it');

rollback;
