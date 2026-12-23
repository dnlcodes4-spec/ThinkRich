# CR-0032: Person lookup & complete data-subject erasure

- **Status:** Captured
- **Requested by:** Owner / engineer (platform testing)
- **Date requested:** 2026-12-23
- **Channel:** message
- **Related:** CR-0009 (VIN identity, member lifecycle anonymisation), CR-0028 (search), ADR-0021 (erasure vs anonymisation), ADR-0015 (voter_ids as identity key)
- **Priority:** P2 (operational + data-protection), security-sensitive

## 1. What the client asked for

Two needs surfaced during admin testing and the "delete every trace of this user" request:
1. Find a person across all their records by any identifier.
2. Completely remove a person from the system.

## 2. Why — the underlying need

A person can exist as several linked rows: an `auth` login, a `profiles` row (admin/leader), a `members` row, a `voter_ids` row, `leader_kym_codes`, and `activity_log` entries. Today there is **no admin way to see all of a person's records together, and no way to fully erase them.** The member lifecycle only **anonymises a frozen member** ([app/app/members/lifecycle-actions.ts](../../../app/app/members/lifecycle-actions.ts)); it does not purge a leader's profile, login, voter ID, or logs. The recent "delete every trace" request had to be executed in **raw SQL against prod**, which is exactly the unreviewed, error-prone path this platform's rules exist to avoid. For a service holding national PII (Nigeria NDPR), a reviewed erasure flow is a necessity, not a nicety.

## 3. Impact analysis

- **Surfaces/flows affected:** New admin "find a person" lookup; a reviewed erasure action on the person/member detail. Roles: restricted to the top tier (super_admin, possibly national_admin) — this is a destructive, high-trust action.
- **Data/schema impact:** No new tables required; a `security definer` RPC should encapsulate the multi-table delete (members → profile → voter_id → auth user, plus cascade/clean leader_kym_codes and log scrub) so it is atomic, authorized, and audited in one place. May need indexes for lookup by email/phone/NIN/VIN (coordinate with CR-0028 T-117).
- **Breaking change?** No (additive), but the erasure action is irreversible by design.
- **Invariants at risk:** **The highest-stakes CR here.** Must enforce: top-tier-only; blocked when the person is a leader still holding other members (reassign first, as the DB RESTRICT already requires); produces a **name-free** audit record of the erasure (so erasure itself doesn't re-introduce PII); never runs under an unlogged path. Decide erasure vs anonymisation policy per record type with the client (legal retention vs full delete).
- **Conflicts with spec or another CR?** Extends CR-0009's lifecycle model; reconcile "anonymise" (current) vs "hard erase" (new) and when each applies.
- **Size:** Large.

## 4. Decision

- **Proceed.** Lookup first (low-risk, high utility), then the erasure flow behind the ADR.
- **Needs an ADR?** **Yes → [ADR-0021](../../architecture/decisions/0021-data-subject-erasure-vs-anonymisation.md)** (Proposed; erasure vs anonymisation policy, authorization, audit, retention).

## 5. Plan

Tasks created on the [task board](../task-board.md):

- [ ] T-133 — ADR: data-subject erasure vs anonymisation policy, authorization, audit, retention.
- [ ] T-134 — Person lookup: find by name / membership number / email / phone / NIN / VIN, showing all linked records.
- [ ] T-135 — `erase_person` security-definer RPC: atomic multi-table purge, top-tier only, name-free audit entry, holds-members guard.
- [ ] T-136 — Admin erasure UI with explicit confirmation + "what will be removed" preview.
- [ ] T-137 — Supporting indexes for identifier lookup.

## 6. Rollback plan

Lookup is read-only (revert the PR). Erasure is irreversible by nature, so the safeguard is **before**-the-fact: the RPC takes a backup snapshot of the rows into a restricted table (or returns them for archival) before deleting, and the action is gated + confirmed. The ADR records the agreed retention/backup rule.

## 7. Outcome

- **Shipped in:** —
- **Client confirmed:** —
