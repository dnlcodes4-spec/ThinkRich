-- 0061: a manual close is a recorded override that appointments respect.
--
-- Review finding F7 item 4, decided by the owner on 2026-12-16:
--   a) any state admin, core or partner, opens the shared registration switch
--      (unchanged);
--   b) the switch on /app/admin/states is a deliberate override. Closing a
--      state by hand sets closed_by_admin, and appointing or reactivating a
--      state admin will not reopen it. Opening it by hand clears the flag.
--
-- Before this, the two paths fought: a national admin could close a state, and
-- the next appointment silently reopened it. Reactivating a state admin did not
-- reopen a state that deactivating them had closed.
--
-- Backfill: every state starts false. Checked 2026-12-16: no closed state has an
-- active state admin, so no state is closed by hand today.
--
-- The automatic close (0031, last state admin gone) leaves the flag alone: that
-- close is not an override, so the next appointment reopens the state.

alter table public.states add column closed_by_admin boolean not null default false;

comment on column public.states.closed_by_admin is
  'True when an admin closed the state by hand on /app/admin/states. Appointments '
  '(lib/states.ts openStateFor) do not reopen it; opening it by hand clears it.';
