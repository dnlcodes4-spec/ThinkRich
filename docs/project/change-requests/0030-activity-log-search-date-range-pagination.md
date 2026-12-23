# CR-0030: Activity log search, date range & pagination

- **Status:** Captured
- **Requested by:** Owner / engineer (platform testing)
- **Date requested:** 2026-12-23
- **Channel:** message
- **Related:** CR-0021 (activity log coverage), CR-0028 (shared list pattern)
- **Priority:** P2

## 1. What the client asked for

Part of the admin search/filter gap report. The activity log is an admin surface that today can only be filtered by action type and shows the last 100 entries, so it can't answer operational questions.

## 2. Why — the underlying need

The log exists for accountability and investigation, but as built it can't answer the questions it's for: **"what did admin X do?", "what happened to member Z?", "what changed on date Y?"** Only the last 100 rows are ever reachable ([app/app/logs/page.tsx](../../../app/app/logs/page.tsx), `.limit(100)`), there's no search by actor/subject, and no date range. As the platform runs, the audit trail becomes effectively write-only.

## 3. Impact analysis

- **Surfaces/flows affected:** Activity page ([app/app/logs/page.tsx](../../../app/app/logs/page.tsx)). Roles: national_admin, super_admin, partner_admin (RLS already scopes partner admins to their partition — keep that).
- **Current state (verified):** action-type filter only; hard `.limit(100)`; newest-first; no actor/subject search; no date range.
- **Data/schema impact:** None for filtering. For "everything about member Z", `subject_id`/`subject_type` already exist on `activity_log`; a supporting index on `(created_at)`, `(actor_id)`, `(subject_type, subject_id)` may be worth adding — assess during build.
- **Breaking change?** No (additive).
- **Invariants at risk:** None. Keep reads under RLS (`activity_log_select_scoped`); do not widen partner scope via a filter.
- **Conflicts with spec or another CR?** None. Reuses the CR-0028 list/pagination pattern.
- **Size:** Medium.

## 4. Decision

- **Proceed**, reusing the CR-0028 pagination/list primitives.
- **Needs an ADR?** No.

## 5. Plan

Tasks created on the [task board](../task-board.md):

- [ ] T-125 — Pagination on the activity log (replace the 100-row cap with keyset paging).
- [ ] T-126 — Date-range filter (from/to) on the log.
- [ ] T-127 — Search by actor name and filter by actor; "activity for this subject" view (member/profile).
- [ ] T-128 — Indexes to support the above if query plans need them.

## 6. Rollback plan

Revert the PR to restore the current filtered-100 view. No data migration unless indexes are added (those have trivial down-migrations: `drop index`).

## 7. Outcome

- **Shipped in:** —
- **Client confirmed:** —
