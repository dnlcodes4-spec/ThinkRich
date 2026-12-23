# CR-0029: Export filtered admin lists to CSV

- **Status:** Captured
- **Requested by:** Owner / engineer (platform testing)
- **Date requested:** 2026-12-23
- **Channel:** message
- **Related:** CR-0028 (export the filtered view it produces), CR-0026 (partner scope)
- **Priority:** P2 (high operational value; depends on CR-0028 filters)

## 1. What the client asked for

Part of the broader "no way to search, filter and work with people on the admin side" report. Exporting a filtered list is the natural companion: once you can narrow to a cohort, you need to take it out of the app.

## 2. Why — the underlying need

An org running a national voter roll needs its data **outside the screen**: reporting to stakeholders, offline canvassing lists, sharing an LGA's voters with a coordinator, reconciliation. Today there is **no export of any kind** (verified: no CSV/download anywhere in the app). Everything is trapped behind a 200-row on-screen cap.

## 3. Impact analysis

- **Surfaces/flows affected:** Registered voters roster first; Team and the activity log later. Roles: super_admin, national_admin, and scoped admins (export always reflects the caller's RLS scope + active filters).
- **Data/schema impact:** None. Export is a read of the already-authorized query, streamed as `text/csv`.
- **Breaking change?** No (additive).
- **Invariants at risk:** **PII handling.** An export is a bulk PII extract (names, phone, email, VIN/NIN). Must: run under the caller's RLS (never service role), respect the active filters/scope, exclude or mask anonymised/deleted rows, and emit an `activity_log` entry recording who exported what scope (not the row contents). Confirm which columns are permitted in an export with the client before including NIN/VIN.
- **Conflicts with spec or another CR?** None. Should land after CR-0028 so "export" means "export the current filtered view."
- **Size:** Small–medium.

## 4. Decision

- **Proceed**, after CR-0028. Scope the first cut to the voters roster.
- **Needs an ADR?** No — but the **column policy for exported PII** is a client decision to capture in this CR before build (see §3).

## 5. Plan

Tasks created on the [task board](../task-board.md):

- [ ] T-121 — CSV export endpoint/action for the roster: streams the caller's current filtered, RLS-scoped query.
- [ ] T-122 — "Export CSV" control on the roster (exports the active filter/scope, not just the visible page).
- [ ] T-123 — Log an `export` activity entry (actor + scope/filters + row count; never the PII itself).
- [ ] T-124 — Confirm exported-column policy with client (include/mask NIN & VIN?) and enforce it.

## 6. Rollback plan

Revert the PR; the export control and endpoint disappear, no data change. Feature-flag the control if a staged rollout is wanted.

## 7. Outcome

- **Shipped in:** —
- **Client confirmed:** —
