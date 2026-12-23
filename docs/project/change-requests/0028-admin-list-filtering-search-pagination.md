# CR-0028: Admin list filtering, search & pagination

- **Status:** Captured
- **Requested by:** Owner / engineer (platform testing)
- **Date requested:** 2026-12-23
- **Channel:** message
- **Related:** CR-0025 (no-email filter, the one existing roster filter), CR-0026 (partner partitioning / RLS scope), CR-0032 (person lookup), CR-0029 (export builds on these filters)
- **Priority:** P1 (blocks day-to-day admin operation at scale)

## 1. What the client asked for

> "There is no way to actually search and filter in the superadmin side. Like, you can't search for a particular person and filter properly to get them and find them, or you can't filter to get specific member in a state, that kind of thing."

## 2. Why — the underlying need

As the roll grows (1,200+ voters already) a super/national admin needs to **find and work with a subset**: everyone in a state/LGA/ward/polling unit, a specific person by any identifier, only active vs frozen, etc. Today the admin surfaces are flat, capped lists with almost no filtering, so most of the data is unreachable and routine tasks (find this voter, audit this LGA) are impossible from the UI.

## 3. Impact analysis

- **Surfaces/flows affected:** Registered voters roster ([app/app/members/page.tsx](../../../app/app/members/page.tsx)); Team ([app/app/admin/team/page.tsx](../../../app/app/admin/team/page.tsx)); Correction requests ([app/app/corrections/page.tsx](../../../app/app/corrections/page.tsx)). Roles: super_admin, national_admin, state/lg/ward admins, unit coordinators, leaders (every scope, filters simply narrow within whatever RLS already allows).
- **Current state (verified):**
  - Members: name + membership-number search and a "no email" filter only, hard `.limit(200)`, no pagination, fixed sort by number.
  - Team: role/level tabs only, **no search, no limit at all** (loads every subordinate of a level in one query — a correctness/perf risk for the leader tier nationally).
  - Corrections: `.limit(100)`, no filters.
  - No geographic filter anywhere; the `GeoPicker` component exists but is wired into no list view.
- **Data/schema impact:** None required for filtering (filters are query predicates on existing columns). Pagination needs no schema change (keyset or range on `membership_number` / `created_at`). Indexes may be advisable for search-by-identifier (see CR-0032); assess during build.
- **Breaking change?** No. Additive to existing pages; default (no filters) behaves as today except pagination replaces the silent 200-cap.
- **Invariants at risk:** None. **Authorization stays in RLS** — filters only narrow within the caller's existing scope; the server must never widen scope via a filter param. Re-check that every new query still runs under the caller's client, not the service role.
- **Conflicts with spec or another CR?** None. Complements CR-0025 (no-email filter becomes one of several), and must respect CR-0026 partner partitioning (a partner admin's filters stay inside their partition).
- **Size:** Large. Best delivered as a **shared, reusable admin-list pattern** (filter bar + search + pagination), applied to Members first, then Team and Corrections.

## 4. Decision

- **Proceed.** Build a reusable list/filter/pagination component and query helper, roll out roster-first.
- **Needs an ADR?** No. It's a UI + query-shaping pattern reusing existing RLS and `GeoPicker`; no architectural change. (If keyset pagination + search indexing turns out non-trivial, a short ADR on the pagination approach can be split out.)

## 5. Plan

Tasks created on the [task board](../task-board.md):

- [ ] T-115 — Reusable `AdminList` shell: filter bar + results + keyset pagination (no silent caps).
- [ ] T-116 — Geographic scope filter on the roster (reuse `GeoPicker`; state → LGA → ward → PU), constrained to the caller's RLS scope.
- [ ] T-117 — Expand roster search beyond name/number to email, phone, NIN, VIN (coordinate index needs with CR-0032).
- [ ] T-118 — Status filter on the roster (active / frozen / deleted) + sortable columns (registered date, status, area).
- [ ] T-119 — Apply the pattern to Team (name search, geographic filter, pagination; remove the unbounded query).
- [ ] T-120 — Apply the pattern to Correction requests (status + geographic filter + pagination).

## 6. Rollback plan

Each surface ships behind its own PR; revert the PR to restore the prior page. No data migration, so nothing to down-migrate. If pagination misbehaves, revert to the prior `.limit()` query in a one-line follow-up.

## 7. Outcome

- **Shipped in:** —
- **Client confirmed:** —
