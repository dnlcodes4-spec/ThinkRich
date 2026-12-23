# ADR-0021: Data-subject erasure vs anonymisation

- **Status:** Accepted
- **Date:** 2026-12-23
- **Deciders:** Owner / engineer. Decided: erasure is **super-admin only**, **hard delete with a pre-delete snapshot** into `private.erased_persons`, and a **name-free audit** entry. Implemented in migration 0071 (`erase_person`) under CR-0032.
- **Supersedes / Superseded by:** none (extends ADR-0015 voter_ids identity model)

## Context

A person on the platform exists as several linked rows: an `auth.users` login, a
`profiles` row (admin/leader), a `members` row, a `voter_ids` row (the identity key,
ADR-0015), `leader_kym_codes`, and `activity_log` entries. Two needs are unmet (CR-0032):

1. There is no admin way to find all of a person's records, or to remove a person completely.
2. The existing member lifecycle only **anonymises a frozen member**
   (`app/app/members/lifecycle-actions.ts`): it nulls PII and keeps a tombstone (membership
   number + geography) for count integrity. It does **not** purge a leader's profile, login,
   voter ID, or audit entries.

A recent "delete every trace of this user" request therefore had to be executed as **raw SQL
against production** — unreviewed, unlogged, and exactly the path this project's rules exist to
prevent. The platform holds national PII and operates under Nigeria's NDPR, so erasure needs a
reviewed, authorized, audited mechanism, and a clear policy for **when to erase vs anonymise**.

Forces: count integrity (membership numbers are immutable and underpin every statistic);
auditability (we must keep a record that an erasure happened); legal retention (some records may
need to persist in anonymised form); safety (erasure is irreversible); authorization (only the
top tier should erase); referential integrity (a leader holding other members cannot be removed
without reassigning them first — the DB already RESTRICTs this).

## Decision

We will treat **anonymisation as the default** lifecycle endpoint and **full erasure as a
distinct, top-tier, audited action** for genuine data-subject-deletion cases.

- **Anonymise** (existing behaviour, keep): a *member* reaching end-of-life has PII nulled; the
  membership number + geography tombstone remain so counts and history stay intact.
- **Erase** (new): removes a *person* entirely — member row, profile, login, voter ID,
  KYM code, and their activity-log entries — via a single `security definer` RPC
  (`erase_person`) that is **atomic**, **top-tier-only** (super_admin; national_admin TBD),
  **refuses when the person is a leader still holding other members** (reassign first), and
  writes a **name-free** audit entry recording that an erasure occurred (never the erased PII).
  The RPC snapshots the rows it will delete into a restricted archive (or returns them for
  off-system archival) **before** deleting, so an accidental erasure has a recovery path.

The erasure UI (CR-0032) shows a "what will be removed" preview and requires explicit
confirmation. Lookup-by-identifier is read-only and unrestricted to admins within their scope.

## Options considered

1. **Hard-erase everything, no retention** — simplest mental model; satisfies "every trace gone"
   literally. Cons: destroys audit accountability (no record an erasure happened), risks count
   integrity if a non-anonymised member is deleted, irreversible with no recovery, and may
   conflict with any legal retention obligation.
2. **Anonymise only (never hard-delete)** — maximally safe for integrity/audit. Cons: does not
   satisfy genuine erasure/right-to-be-forgotten requests; leaves identifiable `auth`/`profile`
   rows for staff; doesn't match the owner's explicit "completely delete" requests.
3. **Default anonymise + explicit audited erasure (chosen)** — keeps integrity and audit for the
   normal path, provides a real erasure path for deletion requests, with authorization,
   atomicity, a pre-delete snapshot, and a name-free audit trail. Cons: two code paths to
   maintain; requires a clear policy on which applies when (captured here and in CR-0032).

## Consequences

- **Easier:** genuine deletion requests become a reviewed one-click admin action instead of raw
  prod SQL; a person's records become discoverable in one place; audit survives erasure.
- **Harder / obligations:** we must build and secure the `erase_person` RPC and its snapshot
  store; define and document the erase-vs-anonymise policy per record type with the client;
  decide the snapshot retention window; decide whether national_admin may erase or only
  super_admin. These are open questions to settle before build.
- **Risks:** erasure is irreversible beyond the snapshot window — the RPC must be tightly
  gated and tested (allow/deny suite in `supabase/tests/`), mirroring the holds-members guard
  the DB already enforces.
