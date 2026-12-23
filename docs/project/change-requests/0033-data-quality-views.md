# CR-0033: Data-quality views (mismatches, gaps, orphans)

- **Status:** Captured
- **Requested by:** Owner / engineer (platform testing)
- **Date requested:** 2026-12-23
- **Channel:** message
- **Related:** CR-0025 (no-email filter — the one existing data-quality view), CR-0028 (filters), CR-0032 (erasure/lookup)
- **Priority:** P3

## 1. What the client asked for

"Look for others that were not factored in but are also necessary for smooth running." Beyond search/filter, there is nothing that surfaces **bad or inconsistent data** for admins to fix.

## 2. Why — the underlying need

Inconsistencies accumulate silently and corrupt counts and trust. A concrete example found during this review: a leader whose **profile was in Oyo but whose membership number and member record were in Ekiti** (`TWM-EK-…`). Nothing in the app surfaces such mismatches. The "no email on file" filter (CR-0025) is currently the only data-quality tool. Admins need a small set of health views to catch and fix these.

## 3. Impact analysis

- **Surfaces/flows affected:** A new admin "Data health" view (or filters on existing lists). Roles: national_admin, super_admin, and scoped admins (each sees issues within their RLS scope).
- **Candidate checks:** profile-vs-member geography mismatch; members missing email/phone; active staff with no VIN (already partly guarded); frozen members past retention awaiting deletion; leaders over/under their expected cohort; orphaned references.
- **Data/schema impact:** None (checks are queries/views over existing data). Some checks may become Postgres views or `get_advisors`-style functions; assess during build.
- **Breaking change?** No (read-only, additive).
- **Invariants at risk:** None (read-only). Keep under RLS.
- **Conflicts with spec or another CR?** None. Complements CR-0028 and generalises CR-0025.
- **Size:** Small–medium (incremental: ship one check at a time).

## 4. Decision

- **Proceed**, low priority, incremental. Start with the geography-mismatch check (a real defect was found).
- **Needs an ADR?** No.

## 5. Plan

Tasks created on the [task board](../task-board.md):

- [ ] T-138 — "Data health" view scaffold (list of checks, each with a count and a drill-in to the affected rows).
- [ ] T-139 — Check: profile vs member geography mismatch (the Oyo/Ekiti case).
- [ ] T-140 — Check: active staff missing VIN / members missing phone; fold in the existing no-email view.
- [ ] T-141 — Check: frozen members past retention awaiting erasure (links to CR-0032).

## 6. Rollback plan

Revert the PR; views are read-only, no data change.

## 7. Outcome

- **Shipped in:** —
- **Client confirmed:** —
