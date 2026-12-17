-- Review F1/F2 [migration 0063]: the opt-out lifecycle as database functions.
--
--   request_opt_out / cancel_opt_out: own row only, one transaction each.
--   reactivate_member / delete_member: staff only, inside their scope (same
--   predicate as members_select, so the partner partition holds), retention
--   enforced, PII erased, VIN released only when unreferenced, a member-role
--   login deleted but a staff login only unlinked.
-- Seed style mirrors move_member_test.sql. One transaction, rolled back.

begin;

insert into auth.users (id, instance_id, aud, role, email) values
  ('e0000000-0000-4000-8000-00000000b001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','oo-sa1@test.dev'),
  ('e0000000-0000-4000-8000-00000000b002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','oo-sa2@test.dev'),
  ('e0000000-0000-4000-8000-00000000b003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','oo-lead@test.dev'),
  ('e0000000-0000-4000-8000-00000000b004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','oo-su@test.dev'),
  ('e0000000-0000-4000-8000-00000000b005','00000000-0000-0000-0000-000000000000','authenticated','authenticated','oo-na@test.dev'),
  ('e0000000-0000-4000-8000-00000000b006','00000000-0000-0000-0000-000000000000','authenticated','authenticated','oo-pa@test.dev'),
  ('e0000000-0000-4000-8000-00000000b010','00000000-0000-0000-0000-000000000000','authenticated','authenticated','oo-m1@test.dev'),
  ('e0000000-0000-4000-8000-00000000b011','00000000-0000-0000-0000-000000000000','authenticated','authenticated','oo-m2@test.dev');

insert into public.states (id, name, code, is_active) values
  ('e1000000-0000-4000-8000-00000000b001','OoStateOne','OO1', true),
  ('e1000000-0000-4000-8000-00000000b002','OoStateTwo','OO2', true);
insert into public.lgas (id, state_id, name, code) values
  ('e2000000-0000-4000-8000-00000000b001','e1000000-0000-4000-8000-00000000b001','OoLGA1','OOL1'),
  ('e2000000-0000-4000-8000-00000000b002','e1000000-0000-4000-8000-00000000b002','OoLGA2','OOL2');
insert into public.wards (id, lga_id, name) values
  ('e3000000-0000-4000-8000-00000000b001','e2000000-0000-4000-8000-00000000b001','OoWard1'),
  ('e3000000-0000-4000-8000-00000000b002','e2000000-0000-4000-8000-00000000b002','OoWard2');
insert into public.polling_units (id, ward_id, name) values
  ('e4000000-0000-4000-8000-00000000b001','e3000000-0000-4000-8000-00000000b001','OoPU1'),
  ('e4000000-0000-4000-8000-00000000b002','e3000000-0000-4000-8000-00000000b002','OoPU2');

insert into public.voter_ids (vin) values
  ('OOVINMONE0000000001'),('OOVINMTWO0000000001'),('OOVINSTAFF000000001'),('OOVINMPART000000001');

-- Staff (inactive: sidesteps profiles_vin_required; caller_ctx ignores status).
-- The leader carries the staff VIN that their own member row also uses.
insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, vin_id, status) values
  ('e0000000-0000-4000-8000-00000000b004','super_admin','OO_SU',null,null,null,null,null,null,'inactive'),
  ('e0000000-0000-4000-8000-00000000b005','national_admin','OO_NA',null,null,null,null,null,null,'inactive'),
  ('e0000000-0000-4000-8000-00000000b001','state_admin','OO_SA1','e1000000-0000-4000-8000-00000000b001',null,null,null,null,null,'inactive'),
  ('e0000000-0000-4000-8000-00000000b002','state_admin','OO_SA2','e1000000-0000-4000-8000-00000000b002',null,null,null,null,null,'inactive'),
  ('e0000000-0000-4000-8000-00000000b003','leader','OO_LEAD','e1000000-0000-4000-8000-00000000b001','e2000000-0000-4000-8000-00000000b001','e3000000-0000-4000-8000-00000000b001','e4000000-0000-4000-8000-00000000b001',null,'OOVINSTAFF000000001','inactive');
insert into public.partners (id, name, kind, scope_state_id, code, created_by) values
  ('ea000000-0000-4000-8000-00000000b001','Oo Partner One','community', null,'OOP1','e0000000-0000-4000-8000-00000000b004');
insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, status) values
  ('e0000000-0000-4000-8000-00000000b006','partner_admin','OO_PA',null,null,null,null,'ea000000-0000-4000-8000-00000000b001','inactive');
-- member logins
insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, vin_id, status) values
  ('e0000000-0000-4000-8000-00000000b010','member','OO_M1_LOGIN','e1000000-0000-4000-8000-00000000b001','e2000000-0000-4000-8000-00000000b001','e3000000-0000-4000-8000-00000000b001','e4000000-0000-4000-8000-00000000b001',null,'OOVINMONE0000000001','active'),
  ('e0000000-0000-4000-8000-00000000b011','member','OO_M2_LOGIN','e1000000-0000-4000-8000-00000000b001','e2000000-0000-4000-8000-00000000b001','e3000000-0000-4000-8000-00000000b001','e4000000-0000-4000-8000-00000000b001',null,null,'active');

-- M1 (login, active), M2 (login, active), MS (the leader's own member row,
-- frozen), MP (partner P1, frozen). All in S1.
insert into public.members
  (id, registered_by, user_id, state_id, lga_id, ward_id, polling_unit_id, partner_id, full_name, date_of_birth, nin, vin_id, email, passport_photo_url, status) values
  ('ef000000-0000-4000-8000-00000000b010','e0000000-0000-4000-8000-00000000b003','e0000000-0000-4000-8000-00000000b010','e1000000-0000-4000-8000-00000000b001','e2000000-0000-4000-8000-00000000b001','e3000000-0000-4000-8000-00000000b001','e4000000-0000-4000-8000-00000000b001', null,'OoMemberOne','1990-01-01','OONINONE001','OOVINMONE0000000001','oo-m1@test.dev','m1/photo.jpg','active'),
  ('ef000000-0000-4000-8000-00000000b011','e0000000-0000-4000-8000-00000000b003','e0000000-0000-4000-8000-00000000b011','e1000000-0000-4000-8000-00000000b001','e2000000-0000-4000-8000-00000000b001','e3000000-0000-4000-8000-00000000b001','e4000000-0000-4000-8000-00000000b001', null,'OoMemberTwo','1990-01-01','OONINTWO001','OOVINMTWO0000000001','oo-m2@test.dev',null,'active'),
  ('ef000000-0000-4000-8000-00000000b012','e0000000-0000-4000-8000-00000000b004','e0000000-0000-4000-8000-00000000b003','e1000000-0000-4000-8000-00000000b001','e2000000-0000-4000-8000-00000000b001','e3000000-0000-4000-8000-00000000b001','e4000000-0000-4000-8000-00000000b001', null,'OoMemberStaff','1990-01-01','OONINSTAFF01','OOVINSTAFF000000001','oo-ms@test.dev',null,'frozen'),
  ('ef000000-0000-4000-8000-00000000b013','e0000000-0000-4000-8000-00000000b004', null,'e1000000-0000-4000-8000-00000000b001','e2000000-0000-4000-8000-00000000b001','e3000000-0000-4000-8000-00000000b001','e4000000-0000-4000-8000-00000000b001','ea000000-0000-4000-8000-00000000b001','OoMemberPartner','1990-01-01','OONINPART01','OOVINMPART000000001','oo-mp@test.dev',null,'frozen');
-- 0064 fixtures, seeded as the table owner (the API can no longer do this):
-- MX in S1 linked to a member login that lives in S2 (outside SA1's scope),
-- MY in S1 linked to an Auth user with no profile.
insert into auth.users (id, instance_id, aud, role, email) values
  ('e0000000-0000-4000-8000-00000000b012','00000000-0000-0000-0000-000000000000','authenticated','authenticated','oo-other@test.dev'),
  ('e0000000-0000-4000-8000-00000000b013','00000000-0000-0000-0000-000000000000','authenticated','authenticated','oo-noprofile@test.dev'),
  ('e0000000-0000-4000-8000-00000000b016','00000000-0000-0000-0000-000000000000','authenticated','authenticated','oo-unlinked@test.dev');
insert into public.profiles (id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, status) values
  ('e0000000-0000-4000-8000-00000000b012','member','OO_OTHER_LOGIN','e1000000-0000-4000-8000-00000000b002','e2000000-0000-4000-8000-00000000b002','e3000000-0000-4000-8000-00000000b002','e4000000-0000-4000-8000-00000000b002','active');
insert into public.voter_ids (vin) values ('OOVINMX000000000001'),('OOVINMY000000000001'),('OOVININS0000000001');
insert into public.members
  (id, registered_by, user_id, state_id, lga_id, ward_id, polling_unit_id, full_name, date_of_birth, nin, vin_id, email, status) values
  ('ef000000-0000-4000-8000-00000000b014','e0000000-0000-4000-8000-00000000b003','e0000000-0000-4000-8000-00000000b012','e1000000-0000-4000-8000-00000000b001','e2000000-0000-4000-8000-00000000b001','e3000000-0000-4000-8000-00000000b001','e4000000-0000-4000-8000-00000000b001','OoMemberX','1990-01-01','OONINMX01','OOVINMX000000000001','oo-mx@test.dev','frozen'),
  ('ef000000-0000-4000-8000-00000000b015','e0000000-0000-4000-8000-00000000b003','e0000000-0000-4000-8000-00000000b013','e1000000-0000-4000-8000-00000000b001','e2000000-0000-4000-8000-00000000b001','e3000000-0000-4000-8000-00000000b001','e4000000-0000-4000-8000-00000000b001','OoMemberY','1990-01-01','OONINMY01','OOVINMY000000000001','oo-my@test.dev','frozen');
-- members_sync_profile_scope just copied MX's geography onto that login;
-- put it back in S2 so it really is outside SA1's scope.
update public.profiles
   set state_id = 'e1000000-0000-4000-8000-00000000b002', lga_id = 'e2000000-0000-4000-8000-00000000b002',
       ward_id = 'e3000000-0000-4000-8000-00000000b002', polling_unit_id = 'e4000000-0000-4000-8000-00000000b002'
 where id = 'e0000000-0000-4000-8000-00000000b012';
insert into public.opt_out_requests (member_id, status, retention_until) values
  ('ef000000-0000-4000-8000-00000000b014','frozen', now() - interval '1 day'),
  ('ef000000-0000-4000-8000-00000000b015','frozen', now() - interval '1 day');

-- Open requests for MS and MP, retention already elapsed.
insert into public.opt_out_requests (member_id, status, retention_until) values
  ('ef000000-0000-4000-8000-00000000b012','frozen', now() - interval '1 day'),
  ('ef000000-0000-4000-8000-00000000b013','frozen', now() - interval '1 day');

create or replace function pg_temp.as_user(sub text) returns void language plpgsql as $$
begin
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims', json_build_object('sub', sub)::text, true);
end $$;

do $$
declare
  n int; ok boolean; rv text; reg uuid; uid uuid; photo text;
  M1 constant uuid := 'ef000000-0000-4000-8000-00000000b010';
begin
  -- ═════ member: opt out / cancel ═════
  -- 1. M1 pauses: frozen, one open request, 30-day retention, leader returned.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b010');
  select registered_by into reg from public.request_opt_out('  moving abroad ');
  if reg is distinct from 'e0000000-0000-4000-8000-00000000b003'::uuid then raise exception '1: wrong registered_by'; end if;
  reset role;
  select count(*) into n from public.members where id = M1 and status = 'frozen' and frozen_at is not null;
  if n <> 1 then raise exception '1: member not frozen'; end if;
  select count(*) into n from public.opt_out_requests where member_id = M1 and status = 'frozen'
    and reason = 'moving abroad' and retention_until between now() + interval '29 days' and now() + interval '31 days';
  if n <> 1 then raise exception '1: open request missing or wrong retention'; end if;

  -- 2. Pausing twice is refused.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b010');
  ok := false;
  begin perform public.request_opt_out(null);
  exception when sqlstate 'P0002' then ok := true; end;
  if not ok then raise exception '2: paused twice'; end if;

  -- 3. Cancel: active again, request resolved by the member.
  perform public.cancel_opt_out();
  reset role;
  select count(*) into n from public.members where id = M1 and status = 'active' and frozen_at is null;
  if n <> 1 then raise exception '3: not reactivated'; end if;
  select count(*) into n from public.opt_out_requests where member_id = M1 and status = 'reactivated'
    and resolved_by = 'e0000000-0000-4000-8000-00000000b010';
  if n <> 1 then raise exception '3: request not resolved'; end if;

  -- 4. Cancel when not paused is refused; staff with no member row cannot pause.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b010');
  ok := false;
  begin perform public.cancel_opt_out();
  exception when sqlstate 'P0002' then ok := true; end;
  if not ok then raise exception '4: cancelled an active membership'; end if;
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b001');
  ok := false;
  begin perform public.request_opt_out(null);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '4: non-member paused'; end if;

  -- 5. Over-long reason refused.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b010');
  ok := false;
  begin perform public.request_opt_out(repeat('r', 501));
  exception when string_data_right_truncation then ok := true; end;
  if not ok then raise exception '5: over-long reason accepted'; end if;

  -- ═════ staff: reactivate ═════
  perform public.request_opt_out(null);  -- M1 paused again

  -- 6. Another member, and an out-of-state admin, cannot reactivate M1.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b011');
  ok := false;
  begin perform public.reactivate_member(M1);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '6: member reactivated someone'; end if;
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b002');
  ok := false;
  begin perform public.reactivate_member(M1);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '6: out-of-scope admin reactivated'; end if;

  -- 7. Deletion before the retention window is refused.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b001');
  ok := false;
  begin perform public.delete_member(M1);
  exception when sqlstate 'P0002' then ok := true; end;
  if not ok then raise exception '7: deleted inside retention'; end if;

  -- 8. The in-scope leader reactivates; the member's login comes back.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b003');
  select user_id into uid from public.reactivate_member(M1);
  if uid is distinct from 'e0000000-0000-4000-8000-00000000b010'::uuid then raise exception '8: wrong user_id'; end if;
  reset role;
  select count(*) into n from public.opt_out_requests where member_id = M1 and status = 'frozen';
  if n <> 0 then raise exception '8: request left open'; end if;
  select count(*) into n from public.members where id = M1 and status = 'active';
  if n <> 1 then raise exception '8: not active'; end if;

  -- 9. Reactivating an active member is refused.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b003');
  ok := false;
  begin perform public.reactivate_member(M1);
  exception when sqlstate 'P0002' then ok := true; end;
  if not ok then raise exception '9: reactivated an active member'; end if;

  -- ═════ staff: delete ═════
  -- 10. M1 pauses, retention elapses, SA2 (other state) is refused, SA1 deletes.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b010');
  perform public.request_opt_out(null);
  reset role;
  update public.opt_out_requests set retention_until = now() - interval '1 day' where member_id = M1 and status = 'frozen';
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b002');
  ok := false;
  begin perform public.delete_member(M1);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '10: out-of-scope admin deleted'; end if;
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b001');
  select d.delete_auth_user, d.passport_photo_url into uid, photo from public.delete_member(M1) d;
  reset role;
  if uid is distinct from 'e0000000-0000-4000-8000-00000000b010'::uuid then raise exception '10: auth user to delete not returned'; end if;
  if photo is distinct from 'm1/photo.jpg' then raise exception '10: photo path not returned'; end if;
  select count(*) into n from public.members where id = M1 and status = 'deleted' and full_name = '(deleted)'
    and nin is null and vin_id is null and email is null and date_of_birth is null
    and passport_photo_url is null and user_id is null and membership_number is not null;
  if n <> 1 then raise exception '10: PII not erased or tombstone lost'; end if;
  select count(*) into n from public.profiles where id = 'e0000000-0000-4000-8000-00000000b010';
  if n <> 0 then raise exception '10: member login profile not deleted'; end if;
  select count(*) into n from public.voter_ids where vin = 'OOVINMONE0000000001';
  if n <> 0 then raise exception '10: unreferenced VIN not released'; end if;
  select count(*) into n from public.opt_out_requests where member_id = M1 and status = 'deleted'
    and resolved_by = 'e0000000-0000-4000-8000-00000000b001';
  if n <> 1 then raise exception '10: request not resolved as deleted'; end if;
  -- 10b. The photo and the login are queued for the app to remove (0070).
  select count(*) into n from private.pending_erasures where member_id = M1
    and ((kind = 'photo' and ref = 'm1/photo.jpg')
      or (kind = 'auth_user' and ref = 'e0000000-0000-4000-8000-00000000b010'));
  if n <> 2 then raise exception '10b: photo and login not both queued (%)', n; end if;

  -- 11. Deleting a staffer's member row keeps their staff login and their VIN.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b001');
  select d.delete_auth_user into uid from public.delete_member('ef000000-0000-4000-8000-00000000b012') d;
  reset role;
  if uid is not null then raise exception '11: staff login offered for deletion'; end if;
  select count(*) into n from public.profiles where id = 'e0000000-0000-4000-8000-00000000b003' and role = 'leader';
  if n <> 1 then raise exception '11: staff profile deleted'; end if;
  select count(*) into n from public.voter_ids where vin = 'OOVINSTAFF000000001';
  if n <> 1 then raise exception '11: VIN still used by the staff profile was released'; end if;
  select count(*) into n from private.pending_erasures
   where member_id = 'ef000000-0000-4000-8000-00000000b012' and kind = 'auth_user';
  if n <> 0 then raise exception '11: staff login queued for removal'; end if;

  -- 12. Partner partition: core national admin and core state admin cannot
  --     delete a partner member; the partner admin can.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b005');
  ok := false;
  begin perform public.delete_member('ef000000-0000-4000-8000-00000000b013');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '12: core national admin deleted a partner member'; end if;
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b001');
  ok := false;
  begin perform public.delete_member('ef000000-0000-4000-8000-00000000b013');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '12: core state admin deleted a partner member'; end if;
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b006');
  perform public.delete_member('ef000000-0000-4000-8000-00000000b013');
  reset role;
  select count(*) into n from public.members where id = 'ef000000-0000-4000-8000-00000000b013' and status = 'deleted';
  if n <> 1 then raise exception '12: partner admin deletion not applied'; end if;

  -- 13. Deleting twice is refused.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b006');
  ok := false;
  begin perform public.delete_member('ef000000-0000-4000-8000-00000000b013');
  exception when sqlstate 'P0002' then ok := true; end;
  if not ok then raise exception '13: deleted twice'; end if;

  -- 14. The staff gate helper is not callable directly.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b001');
  ok := false;
  begin perform private.lock_member_for_staff('ef000000-0000-4000-8000-00000000b011');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '14: lock_member_for_staff callable'; end if;

  -- ═════ 0064: the login link ═════
  -- 16. Staff cannot rewrite a member's login link through the API.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b001');
  ok := false;
  begin
    update public.members set user_id = 'e0000000-0000-4000-8000-00000000b016'
     where id = 'ef000000-0000-4000-8000-00000000b011';
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '16: staff rewrote members.user_id'; end if;

  -- 16b. Nor set one when inserting a member (0065).
  ok := false;
  begin
    insert into public.members (registered_by, user_id, state_id, lga_id, ward_id, polling_unit_id, full_name, date_of_birth, nin, email, vin_id)
    values ('e0000000-0000-4000-8000-00000000b001','e0000000-0000-4000-8000-00000000b016',
      'e1000000-0000-4000-8000-00000000b001','e2000000-0000-4000-8000-00000000b001','e3000000-0000-4000-8000-00000000b001','e4000000-0000-4000-8000-00000000b001',
      'OoInsertedLink','1990-01-01','OONININS01','oo-ins@test.dev','OOVININS0000000001');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '16b: staff set members.user_id on insert'; end if;

  -- 17. A linked login outside the caller's scope is unlinked, not deleted.
  select d.delete_auth_user into uid from public.delete_member('ef000000-0000-4000-8000-00000000b014') d;
  reset role;
  if uid is not null then raise exception '17: out-of-scope login handed back for deletion'; end if;
  select count(*) into n from public.profiles where id = 'e0000000-0000-4000-8000-00000000b012';
  if n <> 1 then raise exception '17: out-of-scope login profile deleted'; end if;
  select count(*) into n from public.members where id = 'ef000000-0000-4000-8000-00000000b014' and status = 'deleted' and user_id is null;
  if n <> 1 then raise exception '17: member not deleted and unlinked'; end if;

  -- 18. A linked Auth user with no profile is unlinked, not handed back.
  perform pg_temp.as_user('e0000000-0000-4000-8000-00000000b001');
  select d.delete_auth_user into uid from public.delete_member('ef000000-0000-4000-8000-00000000b015') d;
  reset role;
  if uid is not null then raise exception '18: profile-less login handed back for deletion'; end if;

  -- 15. anon cannot call any of them.
  reset role;
  perform set_config('role','anon',true);
  ok := false;
  begin perform public.reactivate_member(M1);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '15: anon called reactivate_member'; end if;
  ok := false;
  begin perform public.delete_member(M1);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '15: anon called delete_member'; end if;
  ok := false;
  begin perform public.request_opt_out(null);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception '15: anon called request_opt_out'; end if;
  reset role;

  -- 16. Only the service role reads or settles the erasure queue.
  if has_function_privilege('authenticated', 'public.erasures_due(int)', 'execute')
     or has_function_privilege('anon', 'public.erasures_due(int)', 'execute')
     or has_function_privilege('authenticated', 'public.erasure_result(bigint, text)', 'execute') then
    raise exception '16: an API role can reach the erasure queue';
  end if;
  -- A failure counts an attempt and waits; success removes the item.
  select e.id into n from private.pending_erasures e where e.member_id = M1 and e.kind = 'photo';
  if public.erasure_result(n, 'storage down') <> 1 then raise exception '16: attempt not counted'; end if;
  if exists (select 1 from public.erasures_due(100) d where d.id = n) then raise exception '16: retried before its wait'; end if;
  if public.erasure_result(n) <> 0 then raise exception '16: success not reported'; end if;
  if exists (select 1 from private.pending_erasures where id = n) then
    raise exception '16: settled item not removed';
  end if;

  raise notice 'opt_out_lifecycle_test: all checks passed';
end $$;

rollback;
