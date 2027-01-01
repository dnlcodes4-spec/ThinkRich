# Architecture Decision Records (ADRs)

An **ADR** captures a single architecturally significant decision: its context, the choice
made, and its consequences. ADRs are **immutable** once accepted — if a decision changes, we
write a new ADR that supersedes the old one, rather than editing history. This gives future
contributors (and our future selves) the *why* behind the system.

Format based on Michael Nygard's [original ADR pattern](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions).

## When to write one

Write an ADR when a decision:

- is hard or costly to reverse (framework, database, auth model), **or**
- affects the structure, security, or cross-cutting behavior of the system, **or**
- a future contributor would reasonably ask "why did we do it this way?"

Small, local, easily-reversed choices do **not** need an ADR.

## How to add one

1. Copy [`template.md`](template.md) to `NNNN-short-title.md` using the next number.
2. Fill it in; set status to `Proposed`.
3. Open it in a PR (ideally alongside the change it documents).
4. On merge, set status to `Accepted`.

## Statuses

`Proposed` → `Accepted` → (`Deprecated` | `Superseded by ADR-XXXX`)

## Index

| ADR | Title | Status |
|-----|-------|--------|
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted |
| [0002](0002-nextjs-16-app-router.md) | Use Next.js 16 App Router as the single framework | Accepted |
| [0003](0003-supabase-as-backend.md) | Use Supabase for database, auth, and storage | Accepted |
| [0004](0004-pwa-for-members-app.md) | Deliver the members' app as a PWA | Accepted |
| [0005](0005-rls-as-authorization-boundary.md) | Use Postgres RLS as the authorization boundary | Accepted |
| [0006](0006-design-system-and-brand.md) | Adopt a token-based design system with the Think-Winners brand palette | Accepted |
| [0007](0007-dual-brand-palette.md) | Dual-brand palette — ThinkRich (navy) + Think-Winners (green) | Superseded (0008) |
| [0008](0008-single-navy-brand.md) | Single navy + gold brand — Think-Winners reverts from green | Accepted (amended by 0010) |
| [0009](0009-type-system.md) | Type system — Zodiak (display) + Hanken Grotesk (body), replacing Geist | Accepted |
| [0010](0010-thinkrich-black-brand.md) | ThinkRich umbrella adopts a black + green brand (per-surface) | Accepted |
| [0011](0011-auth-email-password.md) | Authentication — email + password via Supabase Auth | Accepted |
| [0012](0012-national-admin-bootstrap.md) | Bootstrapping the first national admin (dev-only page + prod seed) | Accepted |
| [0014](0014-two-origin-host-split.md) | One deployment, two origins, split by Host in the proxy | Proposed |
| [0015](0015-voter-identity-and-role-upgrades.md) | Voter identity storage and the role-upgrade model | Proposed |
| [0016](0016-everyone-is-a-member.md) | Everyone is a member — staff hold a membership keyed to home registration | Accepted |
| [0017](0017-super-admin-owner-role.md) | Super Admin (owner) role above National | Accepted |
| [0018](0018-partner-organisations-and-tenancy.md) | Partner organisations and the `partner_id` tenancy model | Accepted |
| [0019](0019-sql-suites-against-production.md) | Run the SQL suites against production, rolled back | Accepted |
| [0020](0020-service-role-only-for-listed-reasons.md) | The service role is used only for listed reasons | Accepted |
| [0021](0021-data-subject-erasure-vs-anonymisation.md) | Data-subject erasure vs anonymisation (default anonymise + audited erasure) | Proposed |
| [0022](0022-dashboard-surface-inter-and-navy-only.md) | Dashboard surface: Inter and navy only | Accepted |
