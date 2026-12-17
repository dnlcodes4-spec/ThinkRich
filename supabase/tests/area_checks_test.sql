-- Review F7 item 7 [migration 0069]: the app's area checks are the insert
-- policies themselves.
--
-- For each case the caller asks the can_* function, then tries the real insert
-- under RLS. Both must give the expected answer, so the question the app asks
-- and the rule the database enforces cannot drift apart. Covers the partner
-- rules the old TypeScript copies never knew (a partner admin's state ceiling).
-- One transaction, rolled back.

begin;

insert into auth.users (id, instance_id, aud, role, email) values
  ('d0000000-0000-4000-8000-0000000a7e01','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ac-sa1@test.dev'),
  ('d0000000-0000-4000-8000-0000000a7e02','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ac-lg1@test.dev'),
  ('d0000000-0000-4000-8000-0000000a7e03','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ac-lead@test.dev'),
  ('d0000000-0000-4000-8000-0000000a7e04','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ac-pa@test.dev'),
  ('d0000000-0000-4000-8000-0000000a7e05','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ac-su@test.dev'),
  -- logins for the profiles the cases try to create
  ('d0000000-0000-4000-8000-0000000a7e11','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ac-new1@test.dev'),
  ('d0000000-0000-4000-8000-0000000a7e12','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ac-new2@test.dev'),
  ('d0000000-0000-4000-8000-0000000a7e13','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ac-new3@test.dev'),
  ('d0000000-0000-4000-8000-0000000a7e14','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ac-new4@test.dev'),
  ('d0000000-0000-4000-8000-0000000a7e15','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ac-new5@test.dev'),
  ('d0000000-0000-4000-8000-0000000a7e16','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ac-new6@test.dev'),
  ('d0000000-0000-4000-8000-0000000a7e06','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ac-plead@test.dev');

-- S1 > L1 > W1 > PU1 and S2 > L2 > W2 > PU2
insert into public.states (id, name, code, is_active) values
  ('d1000000-0000-4000-8000-0000000a7e01','AcStateOne','AC1', true),
  ('d1000000-0000-4000-8000-0000000a7e02','AcStateTwo','AC2', true);
insert into public.lgas (id, state_id, name, code) values
  ('d2000000-0000-4000-8000-0000000a7e01','d1000000-0000-4000-8000-0000000a7e01','AcLga1','ACL1'),
  ('d2000000-0000-4000-8000-0000000a7e02','d1000000-0000-4000-8000-0000000a7e02','AcLga2','ACL2');
insert into public.wards (id, lga_id, name) values
  ('d3000000-0000-4000-8000-0000000a7e01','d2000000-0000-4000-8000-0000000a7e01','AcWard1'),
  ('d3000000-0000-4000-8000-0000000a7e02','d2000000-0000-4000-8000-0000000a7e02','AcWard2');
insert into public.polling_units (id, ward_id, name) values
  ('d4000000-0000-4000-8000-0000000a7e01','d3000000-0000-4000-8000-0000000a7e01','AcPu1'),
  ('d4000000-0000-4000-8000-0000000a7e02','d3000000-0000-4000-8000-0000000a7e02','AcPu2');

insert into public.voter_ids (vin) values
  ('ACVINSTATEADMIN0001'),('ACVINLGADMIN0000001'),('ACVINLEADER00000001'),
  ('ACVINMEMBER00000001'),('ACVINMEMBER00000002'),('ACVINMEMBER00000003'),('ACVINMEMBER00000004'),
  ('ACVINPLEADER0000001');

insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, vin_id, status) values
  ('d0000000-0000-4000-8000-0000000a7e01','state_admin','Ac StateAdmin','d1000000-0000-4000-8000-0000000a7e01',null,null,null,null,'ACVINSTATEADMIN0001','active'),
  ('d0000000-0000-4000-8000-0000000a7e02','lg_admin','Ac LgaAdmin','d1000000-0000-4000-8000-0000000a7e01','d2000000-0000-4000-8000-0000000a7e01',null,null,null,'ACVINLGADMIN0000001','active'),
  ('d0000000-0000-4000-8000-0000000a7e03','leader','Ac Leader','d1000000-0000-4000-8000-0000000a7e01','d2000000-0000-4000-8000-0000000a7e01','d3000000-0000-4000-8000-0000000a7e01','d4000000-0000-4000-8000-0000000a7e01',null,'ACVINLEADER00000001','active');
insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, status) values
  ('d0000000-0000-4000-8000-0000000a7e05','super_admin','Ac Super',null,null,null,null,null,'inactive');
-- A partner whose ceiling is S1, and its admin.
insert into public.partners (id, name, kind, scope_state_id, code, created_by) values
  ('da000000-0000-4000-8000-0000000a7e01','Ac Partner','community','d1000000-0000-4000-8000-0000000a7e01','ACP1','d0000000-0000-4000-8000-0000000a7e05');
insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, status) values
  ('d0000000-0000-4000-8000-0000000a7e04','partner_admin','Ac PartnerAdmin',null,null,null,null,'da000000-0000-4000-8000-0000000a7e01','inactive');
-- A leader of the partner, in PU1 (to test attribution across the partition wall).
insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, vin_id, status) values
  ('d0000000-0000-4000-8000-0000000a7e06','leader','Ac PartnerLeader','d1000000-0000-4000-8000-0000000a7e01','d2000000-0000-4000-8000-0000000a7e01','d3000000-0000-4000-8000-0000000a7e01','d4000000-0000-4000-8000-0000000a7e01','da000000-0000-4000-8000-0000000a7e01','ACVINPLEADER0000001','active');

create or replace function pg_temp.as_user(sub text) returns void language plpgsql as $$
begin
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims', json_build_object('sub', sub)::text, true);
end $$;

do $$
declare
  c record; asked boolean; inserted boolean;
begin
  for c in
    select * from (values
      -- wards: a state admin in its own state, not another
      ('w1', 'd0000000-0000-4000-8000-0000000a7e01',
       $q$select public.can_add_ward('d2000000-0000-4000-8000-0000000a7e01')$q$,
       $q$insert into public.wards (lga_id, name) values ('d2000000-0000-4000-8000-0000000a7e01', 'AcNewWardA')$q$, true),
      ('w2', 'd0000000-0000-4000-8000-0000000a7e01',
       $q$select public.can_add_ward('d2000000-0000-4000-8000-0000000a7e02')$q$,
       $q$insert into public.wards (lga_id, name) values ('d2000000-0000-4000-8000-0000000a7e02', 'AcNewWardB')$q$, false),
      -- a leader cannot add wards at all
      ('w3', 'd0000000-0000-4000-8000-0000000a7e03',
       $q$select public.can_add_ward('d2000000-0000-4000-8000-0000000a7e01')$q$,
       $q$insert into public.wards (lga_id, name) values ('d2000000-0000-4000-8000-0000000a7e01', 'AcNewWardC')$q$, false),
      -- polling units: an LGA admin in its own LGA, not another
      ('p1', 'd0000000-0000-4000-8000-0000000a7e02',
       $q$select public.can_add_polling_unit('d3000000-0000-4000-8000-0000000a7e01')$q$,
       $q$insert into public.polling_units (ward_id, name) values ('d3000000-0000-4000-8000-0000000a7e01', 'AcNewPuA')$q$, true),
      ('p2', 'd0000000-0000-4000-8000-0000000a7e02',
       $q$select public.can_add_polling_unit('d3000000-0000-4000-8000-0000000a7e02')$q$,
       $q$insert into public.polling_units (ward_id, name) values ('d3000000-0000-4000-8000-0000000a7e02', 'AcNewPuB')$q$, false),
      -- a partner admin inside its ceiling, and outside it (the case TypeScript never knew)
      ('p3', 'd0000000-0000-4000-8000-0000000a7e04',
       $q$select public.can_add_polling_unit('d3000000-0000-4000-8000-0000000a7e01')$q$,
       $q$insert into public.polling_units (ward_id, name) values ('d3000000-0000-4000-8000-0000000a7e01', 'AcNewPuC')$q$, true),
      ('p4', 'd0000000-0000-4000-8000-0000000a7e04',
       $q$select public.can_add_polling_unit('d3000000-0000-4000-8000-0000000a7e02')$q$,
       $q$insert into public.polling_units (ward_id, name) values ('d3000000-0000-4000-8000-0000000a7e02', 'AcNewPuD')$q$, false),
      -- profiles: a state admin creates an LGA admin in its state, not in another, and never a national admin
      ('a1', 'd0000000-0000-4000-8000-0000000a7e01',
       $q$select public.can_create_profile('lg_admin', 'd1000000-0000-4000-8000-0000000a7e01', 'd2000000-0000-4000-8000-0000000a7e01', null, null, null)$q$,
       $q$insert into public.profiles (id, role, full_name, state_id, lga_id, status) values ('d0000000-0000-4000-8000-0000000a7e11', 'lg_admin', 'Ac NewOne', 'd1000000-0000-4000-8000-0000000a7e01', 'd2000000-0000-4000-8000-0000000a7e01', 'inactive')$q$, true),
      ('a2', 'd0000000-0000-4000-8000-0000000a7e01',
       $q$select public.can_create_profile('lg_admin', 'd1000000-0000-4000-8000-0000000a7e02', 'd2000000-0000-4000-8000-0000000a7e02', null, null, null)$q$,
       $q$insert into public.profiles (id, role, full_name, state_id, lga_id, status) values ('d0000000-0000-4000-8000-0000000a7e12', 'lg_admin', 'Ac NewTwo', 'd1000000-0000-4000-8000-0000000a7e02', 'd2000000-0000-4000-8000-0000000a7e02', 'inactive')$q$, false),
      ('a3', 'd0000000-0000-4000-8000-0000000a7e01',
       $q$select public.can_create_profile('national_admin', null, null, null, null, null)$q$,
       $q$insert into public.profiles (id, role, full_name, status) values ('d0000000-0000-4000-8000-0000000a7e13', 'national_admin', 'Ac NewThree', 'inactive')$q$, false),
      -- members: a leader in its own polling unit, not another
      ('m1', 'd0000000-0000-4000-8000-0000000a7e03',
       $q$select public.can_register_member('d0000000-0000-4000-8000-0000000a7e03', 'd1000000-0000-4000-8000-0000000a7e01', 'd2000000-0000-4000-8000-0000000a7e01', 'd3000000-0000-4000-8000-0000000a7e01', 'd4000000-0000-4000-8000-0000000a7e01', null)$q$,
       $q$insert into public.members (registered_by, state_id, lga_id, ward_id, polling_unit_id, full_name, date_of_birth, nin, vin_id, email) values ('d0000000-0000-4000-8000-0000000a7e03', 'd1000000-0000-4000-8000-0000000a7e01', 'd2000000-0000-4000-8000-0000000a7e01', 'd3000000-0000-4000-8000-0000000a7e01', 'd4000000-0000-4000-8000-0000000a7e01', 'Ac Member One', '1990-01-01', 'ACNINONE001', 'ACVINMEMBER00000001', 'ac-m1@test.dev')$q$, true),
      ('m2', 'd0000000-0000-4000-8000-0000000a7e03',
       $q$select public.can_register_member('d0000000-0000-4000-8000-0000000a7e03', 'd1000000-0000-4000-8000-0000000a7e02', 'd2000000-0000-4000-8000-0000000a7e02', 'd3000000-0000-4000-8000-0000000a7e02', 'd4000000-0000-4000-8000-0000000a7e02', null)$q$,
       $q$insert into public.members (registered_by, state_id, lga_id, ward_id, polling_unit_id, full_name, date_of_birth, nin, vin_id, email) values ('d0000000-0000-4000-8000-0000000a7e03', 'd1000000-0000-4000-8000-0000000a7e02', 'd2000000-0000-4000-8000-0000000a7e02', 'd3000000-0000-4000-8000-0000000a7e02', 'd4000000-0000-4000-8000-0000000a7e02', 'Ac Member Two', '1990-01-01', 'ACNINTWO001', 'ACVINMEMBER00000002', 'ac-m2@test.dev')$q$, false),
      -- profiles: a partner admin creates inside its own partition, never into the core
      ('a4', 'd0000000-0000-4000-8000-0000000a7e04',
       $q$select public.can_create_profile('state_admin', 'd1000000-0000-4000-8000-0000000a7e01', null, null, null, 'da000000-0000-4000-8000-0000000a7e01')$q$,
       $q$insert into public.profiles (id, role, full_name, state_id, partner_id, status) values ('d0000000-0000-4000-8000-0000000a7e14', 'state_admin', 'Ac NewFour', 'd1000000-0000-4000-8000-0000000a7e01', 'da000000-0000-4000-8000-0000000a7e01', 'inactive')$q$, true),
      ('a5', 'd0000000-0000-4000-8000-0000000a7e04',
       $q$select public.can_create_profile('state_admin', 'd1000000-0000-4000-8000-0000000a7e01', null, null, null, null)$q$,
       $q$insert into public.profiles (id, role, full_name, state_id, status) values ('d0000000-0000-4000-8000-0000000a7e15', 'state_admin', 'Ac NewFive', 'd1000000-0000-4000-8000-0000000a7e01', 'inactive')$q$, false),
      -- the super admin may create a core national admin
      ('a6', 'd0000000-0000-4000-8000-0000000a7e05',
       $q$select public.can_create_profile('national_admin')$q$,
       $q$insert into public.profiles (id, role, full_name, status) values ('d0000000-0000-4000-8000-0000000a7e16', 'national_admin', 'Ac NewSix', 'inactive')$q$, true),
      -- members: a state admin attributes to a core leader in the unit, but not to a partner's leader
      ('m3', 'd0000000-0000-4000-8000-0000000a7e01',
       $q$select public.can_register_member('d0000000-0000-4000-8000-0000000a7e03', 'd1000000-0000-4000-8000-0000000a7e01', 'd2000000-0000-4000-8000-0000000a7e01', 'd3000000-0000-4000-8000-0000000a7e01', 'd4000000-0000-4000-8000-0000000a7e01', null)$q$,
       $q$insert into public.members (registered_by, state_id, lga_id, ward_id, polling_unit_id, full_name, date_of_birth, nin, vin_id, email) values ('d0000000-0000-4000-8000-0000000a7e03', 'd1000000-0000-4000-8000-0000000a7e01', 'd2000000-0000-4000-8000-0000000a7e01', 'd3000000-0000-4000-8000-0000000a7e01', 'd4000000-0000-4000-8000-0000000a7e01', 'Ac Member Three', '1990-01-01', 'ACNINTHR001', 'ACVINMEMBER00000003', 'ac-m3@test.dev')$q$, true),
      ('m4', 'd0000000-0000-4000-8000-0000000a7e01',
       $q$select public.can_register_member('d0000000-0000-4000-8000-0000000a7e06', 'd1000000-0000-4000-8000-0000000a7e01', 'd2000000-0000-4000-8000-0000000a7e01', 'd3000000-0000-4000-8000-0000000a7e01', 'd4000000-0000-4000-8000-0000000a7e01', null)$q$,
       $q$insert into public.members (registered_by, state_id, lga_id, ward_id, polling_unit_id, full_name, date_of_birth, nin, vin_id, email) values ('d0000000-0000-4000-8000-0000000a7e06', 'd1000000-0000-4000-8000-0000000a7e01', 'd2000000-0000-4000-8000-0000000a7e01', 'd3000000-0000-4000-8000-0000000a7e01', 'd4000000-0000-4000-8000-0000000a7e01', 'Ac Member Four', '1990-01-01', 'ACNINFOU001', 'ACVINMEMBER00000004', 'ac-m4@test.dev')$q$, false)
    ) as t(label, caller, ask, act, expected)
  loop
    perform pg_temp.as_user(c.caller);
    execute c.ask into asked;
    begin
      execute c.act;
      inserted := true;
    exception when insufficient_privilege then
      inserted := false;
    end;
    reset role;
    if asked is distinct from c.expected then
      raise exception '%: can_* said %, expected %', c.label, asked, c.expected;
    end if;
    if inserted is distinct from c.expected then
      raise exception '%: the insert %, expected %', c.label,
        case when inserted then 'succeeded' else 'was refused' end, c.expected;
    end if;
  end loop;

  if has_function_privilege('anon', 'public.can_add_ward(uuid)', 'execute')
     or has_function_privilege('anon', 'public.can_create_profile(public.user_role, uuid, uuid, uuid, uuid, uuid)', 'execute') then
    raise exception 'anon can call a can_* function';
  end if;

  raise notice 'area_checks_test: all checks passed';
end $$;

rollback;
