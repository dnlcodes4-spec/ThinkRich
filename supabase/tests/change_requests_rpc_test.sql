-- Review F1/F2 [migration 0062]: change requests and notification read-state
-- are authorized in the database.
--
--   * submit_change_request(): the member is auth.uid()'s own active row.
--   * review_change_request(): reviewer role + private.member_visible scope,
--     the request must still be pending, value and decision land together.
--   * notifications: a user may set read_at on their own rows, nothing else.
-- Seed style mirrors move_member_test.sql. One transaction, rolled back.

begin;

-- ── auth users ──
insert into auth.users (id, instance_id, aud, role, email) values
  ('d0000000-0000-4000-8000-00000000c001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cr-sa1@test.dev'),
  ('d0000000-0000-4000-8000-00000000c002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cr-sa2@test.dev'),
  ('d0000000-0000-4000-8000-00000000c003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cr-lead@test.dev'),
  ('d0000000-0000-4000-8000-00000000c010','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cr-m1@test.dev'),
  ('d0000000-0000-4000-8000-00000000c011','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cr-m2@test.dev'),
  ('d0000000-0000-4000-8000-00000000c020','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cr-su@test.dev'),
  ('d0000000-0000-4000-8000-00000000c021','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cr-na@test.dev'),
  ('d0000000-0000-4000-8000-00000000c022','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cr-pa@test.dev');

-- ── geography: S1 > L1 > W1 > PU1 and S2 > L2 > W2 > PU2 ──
insert into public.states (id, name, code, is_active) values
  ('d1000000-0000-4000-8000-00000000c001','CrStateOne','CR1', true),
  ('d1000000-0000-4000-8000-00000000c002','CrStateTwo','CR2', true);
insert into public.lgas (id, state_id, name, code) values
  ('d2000000-0000-4000-8000-00000000c001','d1000000-0000-4000-8000-00000000c001','CrLGA1','CRL1'),
  ('d2000000-0000-4000-8000-00000000c002','d1000000-0000-4000-8000-00000000c002','CrLGA2','CRL2');
insert into public.wards (id, lga_id, name) values
  ('d3000000-0000-4000-8000-00000000c001','d2000000-0000-4000-8000-00000000c001','CrWard1'),
  ('d3000000-0000-4000-8000-00000000c002','d2000000-0000-4000-8000-00000000c002','CrWard2');
insert into public.polling_units (id, ward_id, name) values
  ('d4000000-0000-4000-8000-00000000c001','d3000000-0000-4000-8000-00000000c001','CrPU1'),
  ('d4000000-0000-4000-8000-00000000c002','d3000000-0000-4000-8000-00000000c002','CrPU2');

insert into public.voter_ids (vin) values
  ('CRVINSAONE000000001'),('CRVINSATWO000000001'),('CRVINLEAD0000000001'),
  ('CRVINMONE0000000001'),('CRVINMTWO0000000001'),('CRVINMPART000000001'),('CRVINMDEL0000000001');

-- ── profiles: a state admin in each state, a leader in S1, two member logins ──
insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, vin_id, status) values
  ('d0000000-0000-4000-8000-00000000c001','state_admin','CR_SA1','d1000000-0000-4000-8000-00000000c001',null,null,null,null,'CRVINSAONE000000001','active'),
  ('d0000000-0000-4000-8000-00000000c002','state_admin','CR_SA2','d1000000-0000-4000-8000-00000000c002',null,null,null,null,'CRVINSATWO000000001','active'),
  ('d0000000-0000-4000-8000-00000000c003','leader','CR_LEAD','d1000000-0000-4000-8000-00000000c001','d2000000-0000-4000-8000-00000000c001','d3000000-0000-4000-8000-00000000c001','d4000000-0000-4000-8000-00000000c001',null,'CRVINLEAD0000000001','active');
insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, status) values
  ('d0000000-0000-4000-8000-00000000c010','member','CR_M1_LOGIN','d1000000-0000-4000-8000-00000000c001','d2000000-0000-4000-8000-00000000c001','d3000000-0000-4000-8000-00000000c001','d4000000-0000-4000-8000-00000000c001',null,'active'),
  ('d0000000-0000-4000-8000-00000000c011','member','CR_M2_LOGIN','d1000000-0000-4000-8000-00000000c001','d2000000-0000-4000-8000-00000000c001','d3000000-0000-4000-8000-00000000c001','d4000000-0000-4000-8000-00000000c001',null,'active');

-- national tier (core) and a partner admin for partner P1 (inactive: sidesteps
-- profiles_vin_required; caller_ctx does not read status)
insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, status) values
  ('d0000000-0000-4000-8000-00000000c020','super_admin','CR_SU',null,null,null,null,null,'inactive'),
  ('d0000000-0000-4000-8000-00000000c021','national_admin','CR_NA',null,null,null,null,null,'inactive');
insert into public.partners (id, name, kind, scope_state_id, code, created_by) values
  ('da000000-0000-4000-8000-00000000c001','Cr Partner One','community', null,'CRP1','d0000000-0000-4000-8000-00000000c020');
insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, status) values
  ('d0000000-0000-4000-8000-00000000c022','partner_admin','CR_PA',null,null,null,null,'da000000-0000-4000-8000-00000000c001','inactive');

-- ── members: M1 active in S1, M2 frozen in S1 ──
insert into public.members
  (id, registered_by, user_id, state_id, lga_id, ward_id, polling_unit_id, partner_id, full_name, date_of_birth, nin, vin_id, email, status) values
  ('df000000-0000-4000-8000-00000000c010','d0000000-0000-4000-8000-00000000c003','d0000000-0000-4000-8000-00000000c010','d1000000-0000-4000-8000-00000000c001','d2000000-0000-4000-8000-00000000c001','d3000000-0000-4000-8000-00000000c001','d4000000-0000-4000-8000-00000000c001', null,'CrMemberOne','1990-01-01','CRNINONE001','CRVINMONE0000000001','cr-m1@test.dev','active'),
  ('df000000-0000-4000-8000-00000000c011','d0000000-0000-4000-8000-00000000c003','d0000000-0000-4000-8000-00000000c011','d1000000-0000-4000-8000-00000000c001','d2000000-0000-4000-8000-00000000c001','d3000000-0000-4000-8000-00000000c001','d4000000-0000-4000-8000-00000000c001', null,'CrMemberTwo','1990-01-01','CRNINTWO001','CRVINMTWO0000000001','cr-m2@test.dev','frozen'),
  -- MP: partner P1's member in S1, no login. MD: core, S1, to be deleted.
  ('df000000-0000-4000-8000-00000000c012','d0000000-0000-4000-8000-00000000c020', null,'d1000000-0000-4000-8000-00000000c001','d2000000-0000-4000-8000-00000000c001','d3000000-0000-4000-8000-00000000c001','d4000000-0000-4000-8000-00000000c001','da000000-0000-4000-8000-00000000c001','CrMemberPartner','1990-01-01','CRNINPART01','CRVINMPART000000001','cr-mp@test.dev','active'),
  ('df000000-0000-4000-8000-00000000c013','d0000000-0000-4000-8000-00000000c003', null,'d1000000-0000-4000-8000-00000000c001','d2000000-0000-4000-8000-00000000c001','d3000000-0000-4000-8000-00000000c001','d4000000-0000-4000-8000-00000000c001', null,'CrMemberDeleted','1990-01-01','CRNINDEL01','CRVINMDEL0000000001','cr-md@test.dev','active');

-- Requests filed directly (as the table owner) for the partition and deletion checks.
insert into public.change_requests (id, member_id, field, new_value) values
  ('dc000000-0000-4000-8000-00000000c001','df000000-0000-4000-8000-00000000c012','account_name','Partner A'),
  ('dc000000-0000-4000-8000-00000000c002','df000000-0000-4000-8000-00000000c010','account_number','0123456789'),
  ('dc000000-0000-4000-8000-00000000c003','df000000-0000-4000-8000-00000000c013','full_name','Gone Member');
update public.members set status = 'frozen' where id = 'df000000-0000-4000-8000-00000000c013';
update public.members set status = 'deleted' where id = 'df000000-0000-4000-8000-00000000c013';

-- ── notifications: two for M1, one for SA1 ──
insert into public.notifications (id, user_id, type, title) values
  ('de000000-0000-4000-8000-00000000c001','d0000000-0000-4000-8000-00000000c010','announcement','one'),
  ('de000000-0000-4000-8000-00000000c002','d0000000-0000-4000-8000-00000000c010','announcement','two'),
  ('de000000-0000-4000-8000-00000000c003','d0000000-0000-4000-8000-00000000c001','announcement','three');

create or replace function pg_temp.as_user(sub text) returns void language plpgsql as $$
begin
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims', json_build_object('sub', sub)::text, true);
end $$;

do $$
declare
  req uuid; req2 uuid; req3 uuid; n int; ok boolean; rv text; muid uuid;
begin
  -- ═════ submit ═════
  -- 1. An active member files a request for their own row; email is lower-cased.
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c010');
  -- 0. Malformed email and over-long values are refused by the function itself.
  ok := false;
  begin perform public.submit_change_request('email', 'not-an-email');
  exception when sqlstate '22023' then ok := true; end;
  if not ok then raise exception '0: malformed email accepted'; end if;
  ok := false;
  begin perform public.submit_change_request('full_name', repeat('a', 201));
  exception when string_data_right_truncation then ok := true; end;
  if not ok then raise exception '0: over-long value accepted'; end if;
  ok := false;
  begin perform public.submit_change_request('full_name', 'Ok Name', repeat('r', 501));
  exception when string_data_right_truncation then ok := true; end;
  if not ok then raise exception '0: over-long reason accepted'; end if;

  -- 0b. A name correction outside 2..120 characters is refused when filed (0066).
  ok := false;
  begin perform public.submit_change_request('full_name', ' X ');
  exception when string_data_right_truncation then ok := true; end;
  if not ok then raise exception '0b: one-character name accepted'; end if;
  ok := false;
  begin perform public.submit_change_request('full_name', repeat('n', 121));
  exception when string_data_right_truncation then ok := true; end;
  if not ok then raise exception '0b: 121-character name accepted'; end if;

  req := public.submit_change_request('email', '  New.Mail@Test.dev ', '  ');
  reset role;
  select new_value into rv from public.change_requests where id = req;
  if rv <> 'new.mail@test.dev' then raise exception '1: email not normalised: %', rv; end if;
  select count(*) into n from public.change_requests where id = req and reason is null
    and member_id = 'df000000-0000-4000-8000-00000000c010';
  if n <> 1 then raise exception '1: request not filed on own row with blank reason as null'; end if;

  -- 2. A second pending request for the same field is refused (23505).
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c010');
  ok := false;
  begin perform public.submit_change_request('email', 'other@test.dev');
  exception when unique_violation then ok := true; end;
  if not ok then raise exception '2: duplicate pending request accepted'; end if;

  -- 3. A field outside the list is refused (check constraint, 23514); vin included.
  ok := false;
  begin perform public.submit_change_request('vin', 'X');
  exception when check_violation then ok := true; end;
  if not ok then raise exception '3: vin accepted as a correctable field'; end if;

  -- 4. An empty value and an unparseable date are refused.
  ok := false;
  begin perform public.submit_change_request('full_name', '   ');
  exception when sqlstate '22023' then ok := true; end;
  if not ok then raise exception '4: empty value accepted'; end if;
  ok := false;
  begin perform public.submit_change_request('date_of_birth', 'not-a-date');
  exception when invalid_datetime_format or datetime_field_overflow then ok := true; end;
  if not ok then raise exception '4: bad date accepted'; end if;
  req2 := public.submit_change_request('full_name', 'Cr Member One Renamed');
  req3 := public.submit_change_request('bank_name', 'Some Bank');

  -- 5. A frozen member cannot file; staff without a member row cannot file.
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c011');
  ok := false;
  begin perform public.submit_change_request('full_name', 'X Y');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '5: frozen member filed a request'; end if;
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c001');
  ok := false;
  begin perform public.submit_change_request('full_name', 'X Y');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '5: non-member filed a request'; end if;

  -- ═════ review ═════
  -- 6. A leader cannot review; a state admin of another state cannot either.
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c003');
  ok := false;
  begin perform public.review_change_request(req2, 'approve');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '6: leader reviewed a request'; end if;
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c002');
  ok := false;
  begin perform public.review_change_request(req2, 'approve');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '6: out-of-scope state admin reviewed a request'; end if;

  -- 7. The member themselves cannot review their own request.
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c010');
  ok := false;
  begin perform public.review_change_request(req2, 'approve');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '7: member reviewed their own request'; end if;

  -- 8. The in-scope state admin approves: value and decision land together,
  --    and the member's login id comes back for the notification.
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c001');
  select member_user_id into muid from public.review_change_request(req2, 'approve');
  if muid is distinct from 'd0000000-0000-4000-8000-00000000c010'::uuid then
    raise exception '8: wrong member_user_id returned: %', muid;
  end if;
  reset role;
  select full_name into rv from public.members where id = 'df000000-0000-4000-8000-00000000c010';
  if rv <> 'Cr Member One Renamed' then raise exception '8: value not applied: %', rv; end if;
  select count(*) into n from public.change_requests where id = req2 and status = 'approved'
    and reviewed_by = 'd0000000-0000-4000-8000-00000000c001' and reviewed_at is not null;
  if n <> 1 then raise exception '8: decision not recorded'; end if;

  -- 9. A second review of the same request is refused (no longer pending).
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c001');
  ok := false;
  begin perform public.review_change_request(req2, 'reject');
  exception when sqlstate 'P0002' then ok := true; end;
  if not ok then raise exception '9: request reviewed twice'; end if;

  -- 10. Reject leaves the member row alone.
  perform public.review_change_request(req3, 'reject');
  reset role;
  select count(*) into n from public.members where id = 'df000000-0000-4000-8000-00000000c010' and bank_name is not distinct from null;
  if n <> 1 then raise exception '10: rejected value was applied'; end if;
  select count(*) into n from public.change_requests where id = req3 and status = 'rejected';
  if n <> 1 then raise exception '10: rejection not recorded'; end if;

  -- 11. Approving the email applies it lower-cased.
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c001');
  perform public.review_change_request(req, 'approve');
  reset role;
  select email into rv from public.members where id = 'df000000-0000-4000-8000-00000000c010';
  if rv <> 'new.mail@test.dev' then raise exception '11: email not applied: %', rv; end if;

  -- 12. A bad decision word is refused.
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c001');
  ok := false;
  begin perform public.review_change_request(req, 'maybe');
  exception when sqlstate '22023' then ok := true; end;
  if not ok then raise exception '12: bad decision accepted'; end if;

  -- 13. Direct writes to change_requests by a member or reviewer stay closed.
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c010');
  ok := false;
  begin
    insert into public.change_requests (member_id, field, new_value)
    values ('df000000-0000-4000-8000-00000000c010', 'account_name', 'Direct');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '13: member inserted a change request directly'; end if;

  -- 12b. The members check itself refuses a blank-ish name (0066).
  reset role;
  ok := false;
  begin update public.members set full_name = ' a ' where id = 'df000000-0000-4000-8000-00000000c010';
  exception when check_violation then ok := true; end;
  if not ok then raise exception '12b: members accepted a one-character name'; end if;

  -- ═════ partner partition ═════
  -- 13a. Core national admin and the S1 state admin cannot review a partner member.
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c021');
  ok := false;
  begin perform public.review_change_request('dc000000-0000-4000-8000-00000000c001', 'approve');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '13a: core national admin reviewed a partner member'; end if;
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c001');
  ok := false;
  begin perform public.review_change_request('dc000000-0000-4000-8000-00000000c001', 'approve');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '13a: core state admin reviewed a partner member'; end if;

  -- 13b. The partner admin cannot review a core member.
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c022');
  ok := false;
  begin perform public.review_change_request('dc000000-0000-4000-8000-00000000c002', 'approve');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '13b: partner admin reviewed a core member'; end if;

  -- 13c. The partner admin reviews their own partner's member.
  perform public.review_change_request('dc000000-0000-4000-8000-00000000c001', 'approve');
  reset role;
  select account_name into rv from public.members where id = 'df000000-0000-4000-8000-00000000c012';
  if rv is distinct from 'Partner A' then raise exception '13c: partner admin approval not applied'; end if;

  -- 13d. The core national admin reviews a core member.
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c021');
  perform public.review_change_request('dc000000-0000-4000-8000-00000000c002', 'reject');
  reset role;
  select count(*) into n from public.change_requests where id = 'dc000000-0000-4000-8000-00000000c002' and status = 'rejected';
  if n <> 1 then raise exception '13d: national admin review not recorded'; end if;

  -- 13e. Approving onto a deleted member is refused and writes nothing.
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c020');
  ok := false;
  begin perform public.review_change_request('dc000000-0000-4000-8000-00000000c003', 'approve');
  exception when sqlstate 'P0002' then ok := true; end;
  if not ok then raise exception '13e: approval written onto a deleted member'; end if;
  reset role;
  select full_name into rv from public.members where id = 'df000000-0000-4000-8000-00000000c013';
  if rv <> 'CrMemberDeleted' then raise exception '13e: deleted member changed: %', rv; end if;

  -- ═════ notifications ═════
  -- 14. A user marks their own notification read.
  perform pg_temp.as_user('d0000000-0000-4000-8000-00000000c010');
  update public.notifications set read_at = now() where id = 'de000000-0000-4000-8000-00000000c001';
  get diagnostics n = row_count;
  if n <> 1 then raise exception '14: own notification not marked read'; end if;

  -- 15. Someone else's notification is untouched (filtered, not an error).
  update public.notifications set read_at = now() where id = 'de000000-0000-4000-8000-00000000c003';
  get diagnostics n = row_count;
  if n <> 0 then raise exception '15: marked another user''s notification read'; end if;

  -- 16. Only read_at is writable, even on one's own row.
  ok := false;
  begin update public.notifications set title = 'hacked' where id = 'de000000-0000-4000-8000-00000000c002';
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '16: notification title was writable'; end if;

  -- 17. A row cannot be handed to another user.
  ok := false;
  begin update public.notifications set user_id = 'd0000000-0000-4000-8000-00000000c001' where id = 'de000000-0000-4000-8000-00000000c002';
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '17: notification user_id was writable'; end if;

  -- 18. anon cannot call either RPC.
  reset role;
  perform set_config('role','anon',true);
  ok := false;
  begin perform public.submit_change_request('full_name', 'X Y');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '18: anon called submit_change_request'; end if;
  ok := false;
  begin perform public.review_change_request('dc000000-0000-4000-8000-00000000c003', 'reject');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '18: anon called review_change_request'; end if;
  reset role;

  raise notice 'change_requests_rpc_test: all checks passed';
end $$;

rollback;
