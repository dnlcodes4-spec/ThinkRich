# ADR-0019: Run the SQL suites against production, rolled back

- **Status:** Accepted
- **Date:** 2026-12-17
- **Deciders:** DNLCodess
- **Supersedes / Superseded by:** none

## Context

The RLS and invariant tests live in `supabase/tests/*.sql`. Nothing ran them automatically, and
twice in one week a migration broke several of them without anyone noticing (0024 broke two
suites for months; 0060 broke seven). A local Supabase stack would be the conventional runner,
but the development machine is short on disk space and the owner does not want tests run on a
local Postgres. Every migration so far has been dry-run against production inside a rolled-back
transaction, and that has worked.

## Decision

We will run every SQL suite against the production database, each inside one transaction that
is rolled back, through `scripts/sql-suites.sh` (`npm run test:sql`). Migrations in the checkout
that production has not recorded yet are run first in the same transaction, so a pull request is
tested against the schema it would ship. CI runs the same script in a `sql` job, one run at a
time, using the `SUPABASE_DB_PASSWORD` repository secret.

## Options considered

1. **Production, rolled back (chosen).** Tests the real schema and real data shapes; nothing to
   install; the same method already used to dry-run every migration. Cons: CI holds the
   production database password; each suite holds a transaction (and row locks on the rows it
   touches) on production for a few seconds; a suite that forgets to scope to its own fixtures
   can see real rows.
2. **Local Supabase (Docker) in CI and on the laptop.** Fully isolated. Cons: rules out the
   laptop (disk); in CI it would also replay all migrations from scratch, which has never been
   verified and may need fixes first.
3. **A Supabase preview branch per run.** Isolated and close to production. Cons: paid compute
   per branch and slower runs.

## Consequences

- Every pull request is checked against the RLS matrix; a migration that breaks a suite fails CI.
- The production database password is a GitHub secret. Pull requests from forks do not receive
  secrets, so the job cannot leak it to an outside contributor; it does rely on the repository
  staying private and its collaborators trusted.
- Suites must keep counting only their own fixtures (the `rls_test.sql` lesson) and must never
  `commit`. The runner strips each suite's own `begin`/`rollback` and owns the transaction.
- Any side effect that escapes a transaction (none today: no `pg_net`, `dblink` or
  `pg_notify` consumers in the suites) would happen for real; reviewing new suites for that is
  part of code review.
- GitHub Actions must be enabled on the repository for any of the CI jobs to run (it has never
  run so far).
