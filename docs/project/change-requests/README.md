# Change Request Register

Every change the client requests after a feature is specced or built is captured here as a
**Change Request (CR)** before any code is written. This register is the index; each CR is its
own file. The full process is in [change-management.md](../change-management.md).

## Why this exists

On a client project, requests arrive verbally and informally ("can we also…", "actually change
this to…"). Without a written record you lose traceability, invite scope creep, and risk
breaking working features with unassessed changes. A CR turns a passing comment into a
reviewable, impact-assessed, trackable unit of work.

## How to add a CR

1. Copy [`template.md`](template.md) to `NNNN-short-title.md` (next number).
2. Fill in what the client said, why, and your impact analysis.
3. Add a row to the register below with status **Captured**.
4. Follow the [change-management flow](../change-management.md): triage → (ADR?) → tasks → build → ship.
5. Update the status as it progresses.

## Statuses

`Captured` → `Assessed` → `Planned` → `In Progress` → `Shipped` (or `Rejected` / `Deferred`)

## Register

| CR | Title | Requested by | Date | Status | Tasks | ADR |
|----|-------|--------------|------|--------|-------|-----|
| [0001](0001-brand-org-structure-and-dual-landing.md) | Brand palette, org structure, dual landing pages | Client | 2026-07-13 | Assessed | T-014, T-016, T-017 | ADR-0006/0007 |
| [0002](0002-polling-units-registration-and-live-count.md) | Polling units, member registration fields, live counts, ThinkRich content | Client | 2026-07-13 | Assessed | T-016, T-018, T-019, T-020, T-001b | — (refines ADR-0005) |
| [0003](0003-ward-tier-and-leadership-model.md) | Ward leadership tier + six-level leadership model | Client | 2026-07-14 | Assessed | T-001b | — |
| [0004](0004-candidate-first-public-landing.md) | Candidate-first public landing (audience pivot) | Client | 2026-07-14 | In Progress | T-017, T-021, T-022 | — |
| [0005](0005-think-winners-navy-brand.md) | Think-Winners brand → navy + gold (correcting green) | Client | 2026-07-14 | In Progress | T-014 | ADR-0008 |
| [0006](0006-thinkrich-root-black-brand.md) | ThinkRich root site → black + green (retire navy on root) | Client | 2026-07-15 | Assessed | T-023, T-024, T-025 | ADR-0010 (proposed) |
| [0007](0007-full-elective-office-coverage.md) | Full elective-office coverage, admin-maintained | Client | 2026-07-28 | In Progress | T-026 … T-031 | ADR-0013 |
| [0008](0008-two-origin-split-apex-landing-thinkwinners-subdomain.md) | Two-origin split — apex serves the umbrella landing, Think-Winners moves to a subdomain | Client | 2026-07-29 | In Progress | T-034 … T-037 | ADR-0014 |
| [0009](0009-vin-identity-role-upgrades-uncapped-leaders-and-membership-card.md) | VIN identity, role upgrades, uncapped leaders, membership card, KYM repair | Client | 2026-07-29 | In Progress | T-038 … T-049 | ADR-0015 |
| [0010](0010-leadership-section-and-president-profile.md) | Leadership section on both landings + President's profile page | Client | 2026-07-29 | Captured | T-050 … T-053 | — |
| [0011](0011-multiple-admins-per-position.md) | More than one admin may hold the same position | Client | 2026-07-30 | Assessed | T-055, T-056, T-057 | — (confirms ADR-0005) |
| [0013](0013-candidate-coverage-upload-ux-and-mapping.md) | Candidate coverage — easy upload UX + complete the mapping | Client (meeting) | 2026-08-03 | Assessed | T-031b, T-031c, T-029, T-030 | — (uses ADR-0013) |
| [0012](0012-thinkwinners-social-links.md) | Community chat links on Think-Winners footer + account, member login in TW nav | Client | 2026-08-04 | In Progress | T-058, T-059 | — |
| [0017](0017-phone-numbers-and-coordinator-registration.md) | Phone numbers on every form + coordinators can register members | Client | 2026-08-05 | Shipped | T-060, T-061, T-062 | — |
| [0014](0014-everyone-is-a-member.md) | Everyone is a member — staff hold real memberships + downloadable cards; counts reflect the movement total | Client (meeting) | 2026-08-06 | In Progress | T-072 … T-076 | ADR-0016 |
| [0015](0015-super-admin-owner-role.md) | Super Admin (owner) role above National: create/delete any admin, oversee everything | Client (meeting) | 2026-08-06 | In Progress | T-084 … T-088 | ADR-0017 |
| [0020](0020-voter-vs-member-terminology.md) | Voter vs member terminology across the dashboard (base tier = voter; member = whole movement) | Client | 2026-08-06 | In Progress | T-077 … T-080 | — (follows CR-0014) |
| [0021](0021-activity-log-coverage.md) | Activity log: record every activity + one source of truth for action labels | Client | 2026-08-06 | In Progress | T-081 … T-083 | — |
| [0022](0022-leader-ten-registrations-milestone.md) | Leader "10 registrations" progress bar + congratulations | Client | 2026-08-07 | Rejected (duplicate of CR-0009) | — | — |
| [0025](0025-email-required-everywhere.md) | Email required everywhere + admin tooling to find & fill members missing an email | Client | 2026-09-05 | Shipped | T-089 … T-093 | — |
| [0026](0026-partner-organisations-and-tenancy.md) | Partner organisations — affiliated tenancy above the geographic hierarchy (political + community partners) | Client | 2026-09-05 | Assessed | T-094 … T-105 | ADR-0018 |
| [0027](0027-membership-card-ward-name.md) | Membership card prints the ward name, not a system-assigned number (revisits CR-0009 §3.5) | Engineer (testing), client confirmed | 2026-12-17 | In Progress | T-111 … T-114 | — |
| [0028](0028-admin-list-filtering-search-pagination.md) | Admin list filtering, search & pagination (geographic scope, wider search, status, real paging) — **P1** | Owner / engineer (testing) | 2026-12-23 | Captured | T-115 … T-120 | — |
| [0029](0029-export-admin-lists-to-csv.md) | Export filtered admin lists to CSV — **P2** | Owner / engineer (testing) | 2026-12-23 | Captured | T-121 … T-124 | — |
| [0030](0030-activity-log-search-date-range-pagination.md) | Activity log search, date range & pagination — **P2** | Owner / engineer (testing) | 2026-12-23 | Captured | T-125 … T-128 | — |
| [0031](0031-bulk-actions-on-admin-lists.md) | Bulk actions on admin lists (bulk provision logins / notify) — **P3** | Owner / engineer (testing) | 2026-12-23 | Captured | T-129 … T-132 | — |
| [0032](0032-person-lookup-and-full-erasure.md) | Person lookup & complete data-subject erasure (security-sensitive) — **P2** | Owner / engineer (testing) | 2026-12-23 | Captured | T-133 … T-137 | [ADR-0021](../../architecture/decisions/0021-data-subject-erasure-vs-anonymisation.md) |
| [0033](0033-data-quality-views.md) | Data-quality views (geo mismatches, gaps, orphans) — **P3** | Owner / engineer (testing) | 2026-12-23 | Captured | T-138 … T-141 | — |
| [0034](0034-dashboard-redesign.md) | Redesign of the whole dashboard, in waves, shell first: **P1** | Owner / engineer | 2027-01-01 | In Progress | T-142 … T-147 | ADR-0022 |
| [0035](0035-delete-accounts-with-voters.md) | Delete an account that still has voters, after a warning: **P1** | Owner / engineer | 2027-01-01 | In Progress | T-144, T-148 | none |

<!--
Example row once CRs exist:
| [0001](0001-rename-unit-to-cell.md) | Rename "Unit" to "Cell" across app | Client (call) | 2026-07-20 | Shipped | T-021, T-022 | ADR-0006 |
-->
