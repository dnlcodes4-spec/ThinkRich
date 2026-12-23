# CR-0031: Bulk actions on admin lists

- **Status:** Captured
- **Requested by:** Owner / engineer (platform testing)
- **Date requested:** 2026-12-23
- **Channel:** message
- **Related:** CR-0028 (operates on the filtered selection), CR-0025 (missing-email flow this would batch)
- **Priority:** P3

## 1. What the client asked for

Surfaced while reviewing the admin side: every operation is one-at-a-time, which does not scale for "smooth running of the platform."

## 2. Why — the underlying need

Routine admin work is inherently batch: provision logins for everyone missing one, notify a cohort, action a reviewed set. Today each is a per-row click ([app/app/members/member-login-cell.tsx](../../../app/app/members/member-login-cell.tsx), lifecycle cells, etc.), so a state admin cannot realistically act on hundreds of people.

## 3. Impact analysis

- **Surfaces/flows affected:** Registered voters roster (primary). Roles: admins with the relevant per-row permission already (bulk must not grant any new authority).
- **Candidate bulk actions:** bulk-provision member logins (members with an email but no login); bulk-notify a filtered cohort; bulk-remind (missing email). Each maps onto an existing single-row server action.
- **Data/schema impact:** None expected (iterate existing actions). A long-running bulk job may need a background/queue approach — assess; may warrant a small ADR if it can't run inside a request.
- **Breaking change?** No (additive).
- **Invariants at risk:** **Authorization + idempotency.** Every item in a bulk run must pass the same per-row RLS/role check as the single action; partial failures must be reported, not silent; re-running must not double-provision or double-send. One `activity_log` summary per bulk run plus per-item results.
- **Conflicts with spec or another CR?** None. Depends on CR-0028 (needs a selection/filter to act on).
- **Size:** Medium (more if a background job is required).

## 4. Decision

- **Proceed**, after CR-0028. Start with bulk-provision-logins (highest value, reuses `provisionMemberLogin`).
- **Needs an ADR?** Only if bulk runs must move to a background job/queue (then `/adr`).

## 5. Plan

Tasks created on the [task board](../task-board.md):

- [ ] T-129 — Multi-select on the roster (select filtered rows / "select all in scope").
- [ ] T-130 — Bulk provision logins (reuse `provisionMemberLogin`; per-item result + one activity summary).
- [ ] T-131 — Bulk notify a filtered cohort (reuse the notification path; respects RLS scope).
- [ ] T-132 — Decide execution model (inline vs background) for large selections; ADR if background.

## 6. Rollback plan

Revert the PR; selection + bulk controls disappear, single-row actions unchanged. If a background job is introduced, disable its trigger to roll back.

## 7. Outcome

- **Shipped in:** —
- **Client confirmed:** —
