# Security & Authorization Model

The platform's defining characteristic is a **hierarchical authorization model** over
**personal data**. This document defines the roles, the trust boundaries, and the threat
model. The reporting process lives in [SECURITY.md](../../SECURITY.md).

---

## Roles & scope

| Role | Scope | Core powers |
|------|-------|-------------|
| **National Admin** | All 37 (36 states + FCT) | Activate states, create/manage State Admins, own the elective-office catalogue, manage any candidacy, full visibility |
| **Partner Admin** | One partner organisation (and, for a state-scoped partner, one state) | The apex of an affiliated partner's own world: everything a National Admin does, confined to `partner_id = own`. Cannot create `super_admin`, `national_admin`, or any core admin. See "The partner partition" below |
| **State Admin** | One assigned state | Oversee members & activities, approve/reject change requests, manage any candidacy inside their state |
| **L.G Admin** | One Local Government | Oversee the wards (and everything below) in the L.G; manage chairman + councillor candidacies in it |
| **Ward Admin** | One ward | Oversee the polling units (and the leaders/members below) in the ward; manage its councillor candidacy |
| **Unit Coordinator** | One polling unit | Coordinate the grassroots leaders in the polling unit |
| **Leader** | Their own registered members | Register members, edit their info, download their cards, KYM |
| **Member** | Self | View own profile, browse candidates in any area, request changes/opt-out |
| **Visitor** | Public site | Read & enquire only |

> **Every role except Member is a leader** (CR-0003) — the table above is one chain of leadership,
> narrowing scope at each step from the National Admin (#1) down to a single Leader with their own members.

Authority strictly narrows as you go down the hierarchy. Scope is stored on `profiles`
(`state_id` / `lga_id` / `ward_id` / `polling_unit_id`) and enforced in the database.

### The National Admin is unscoped (CR-0007)

**Their scope fields are all NULL**, which the `profiles_scope_matches_role` check requires, and
every scope predicate (`member_in_scope`, `profile_in_scope`, `candidacy_in_scope`) short-circuits
to `true` for them. So they see and change anything at any level: any state's members, any tier of
the leadership chain, any candidacy, the whole reference catalogue. Nothing special-cases them;
"no scope set" simply means "nothing constrains the comparison".

Concretely, they may **create any role below them at any geography** (not just a State Admin) and
**manage every tier on the Team page** (not just the tier directly below).

They may also **register a member into any polling unit in the country** (migration `0019`), either
attributing the member to a leader who sits in that polling unit, or holding the member themselves
where no leader exists yet.

That once required scoping the **≤10-members cap** to leaders, so the national admin was not
capped at ten by a rule that never described them. **The cap is gone entirely** as of CR-0009 §3.4:
migration `0023` dropped `enforce_leader_capacity()` and its trigger, and ten is now a milestone the
dashboard celebrates rather than a ceiling the database enforces. Attributing a member to a leader
still counts against that leader, which is the behaviour worth keeping.

Note for reviewers: **no authorization rule ever depended on the cap.** It was a business rule, so
removing it changes what a leader may *do*, never what they may *see*.

One limit remains, and it is a capability limit rather than a scope limit:

- **No national admin may create or edit another national admin.** The rank rule in
  `profiles_insert` / `profiles_update` requires the target to rank strictly lower. This is
  [ADR-0012](decisions/0012-national-admin-bootstrap.md) by design: if the highest privilege could
  mint itself, one compromised session becomes permanent, unbounded access, with no higher
  authority left to revoke it. Additional national admins stay a deliberate DBA action.

Two workflow gates also still apply to everyone, including them, because they are product rules
rather than scope: a state must be **activated** before members can be registered in it (T-019),
and a member must be **18 or older**.

### The partner partition (CR-0026, ADR-0018)

A **partner organisation** is an affiliated group that recruits its own people into ThinkWinners
under its own banner. `profiles` and `members` carry a nullable `partner_id` (`NULL` = the core
movement); `partner_admin` is a scoped peer of `national_admin` (same `role_rank` 1), its scope
fields all NULL and its `partner_id` not null, confined to its own partition and, for a
state-scoped partner, to that state.

Every scope predicate (`member_in_scope`, `profile_in_scope`) now also compares
`partner_id is not distinct from private.current_partner_id()`.

Since 0058 the rule itself lives in `private.member_visible` / `profile_visible`, which take the
caller as one `private.caller_ctx` value and only compare columns. The policies pass it in as
`(select private.caller_ctx())`, so the caller's profile is read once per query rather than once
per row; `member_in_scope` / `profile_in_scope` remain as one-line wrappers over the same rule.
When adding a scope policy, follow that pattern. Consequences of the partner comparison:

- A **core geographic admin** (national, state, LG, ward, unit) has `partner_id IS NULL`, so
  `is not distinct from` matches only `NULL` rows: they never see a partner's members or staff.
- A **partner admin** has a non-null `partner_id`, so they see only their own partition. No
  partner ever sees another.
- The **super admin** already returns `true` in every scope function, so it sees every partition
  unchanged, which is the one cross-cutting view.
- `partner_id` and `membership_number` are **INSERT-only**: `private.freeze_partner_id()` and
  `private.prevent_membership_number_change()` reject any UPDATE that changes them, for every role
  including `service_role`. The one sanctioned exception is
  `public.move_member_to_partition(member, target?)` (CR-0026 Chunk B), a `SECURITY DEFINER` RPC
  that authorizes on `super_admin`, enforces the destination ceiling, moves exactly one
  rank-and-file member (never staff), reissues the number in the destination, and runs its two
  UPDATEs behind a transaction-local `app.partition_move` flag that is off for every other write.
  Each move writes one `activity_log` row in the destination partition.
- The National headline total uses `public.movement_member_count()` (SECURITY DEFINER), which
  deliberately crosses the partition so partner members and staff still count in the movement's
  size. Geographic drill-downs stay RLS-scoped and do not.
- `activity_log` rows written by partner staff carry that staff member's `partner_id` (resolved
  from their profile in `logActivityAs`), so partner activity stays in the partner's partition and
  never lands in the core log. `activity_log_select_scoped` lets a super admin read the whole log, a
  national admin read only core (`partner_id null`) rows, and a partner admin read only its own
  partition.

`partner_admin` cannot create `super_admin`, `national_admin`, or any core admin: the `role_rank`
rule in `profiles_insert` / `profiles_update` still requires the target to rank strictly lower,
and the partner predicate plus the ceiling trigger keep every account it creates inside its
partition and its state ceiling.

**Deactivation.** The super admin can set `partners.status = 'inactive'`. A `BEFORE INSERT`
trigger on `members` and `profiles` (`private.block_inactive_partner_write()`) then rejects any
new member or staff account carrying that partner's id, so a suspended partner cannot grow. Its
existing rows stay readable, its members keep their login and card, and the app shell shows the
partner's staff a "your organisation is suspended" screen. Reactivation is instant and lossless
(the trigger reads the current status on every insert; nothing is mutated on deactivate).

**Cross-partition duplicate registration.** NIN and VIN are globally unique (ADR-0015), so a
registrar can collide with an identity that lives in a partition they cannot see.
`public.identity_registration_status(nin, vin)` is `SECURITY DEFINER` and reports `available` /
`taken_here` / `taken_elsewhere` without revealing which world holds the identity; the
registration actions use it to word the "already registered under another organisation" message.

**Partnership requests.** The public "become a partner" form is anonymous, so it never touches
the database directly: after Zod validation the Server Action writes to `partnership_requests`
with the service role. `partnership_requests_super_all` is the only policy on that table, so a
lead is readable and editable only by the super admin. A honeypot field and a per-email dedupe
are the spam controls until rate limiting arrives (Phase 4).

**Editing a partner.** Name and ceiling are editable by the super admin (caller's client, so
`partners_super_all` authorises it). `partners.code` is never editable, it is baked into every
membership number the partner has issued. The ceiling may widen freely; narrowing to a state is
refused, both in the action and by `private.enforce_partner_ceiling_widen_only()` on
`partners`, when members or staff already sit outside that state. Adding a further
`partner_admin` and resetting a `partner_admin`'s password go through the same super-admin gate
and the shared `provisionPartnerAdmin` helper.

**Resetting a login from the voters list.** Seeing a membership gives no authority over the
account behind it. `resetMemberLoginPassword` reads the account's role with the service role and
refuses unless the caller is more senior (`ROLE_RANK`) or a super admin. Anyone above Member must
also have their account in the caller's area (`profiles` RLS), not only their membership. An account it cannot
read is refused.

---

## Authorization: defense in depth

Three layers, with the **database as the source of truth**:

1. **Row-Level Security (RLS) in Postgres** — the authoritative boundary. Even a bug in the
   app cannot return rows a user isn't entitled to. See
   [ADR-0005](decisions/0005-rls-as-authorization-boundary.md).
2. **Server Actions / server checks** — `requireRole()` / `getUser()` gate mutations and
   sensitive reads before hitting the DB; validate input with Zod.
3. **UI gating** — hide controls a user can't use. **Convenience only, never a security control.**

```mermaid
flowchart LR
    u[User request] --> ui[UI gating]
    ui --> sa[Server Action / server check]
    sa --> rls[Postgres RLS]
    rls --> data[(Rows returned)]
    style rls fill:#1B3A5C,color:#fff
```

### Candidacy writes: containment, not a permission table

Elective-office data (CR-0007, [ADR-0013](decisions/0013-elective-office-catalogue.md)) uses a
different scope shape from members and profiles: a candidacy's constituency can span many LGAs, so
the existing `member_in_scope` style of single-column equality does not apply.

The rule is **geographic containment**: an admin may write a candidacy if and only if its
constituency lies inside their own scope. `private.candidacy_in_scope()` resolves the candidacy
down to (state, LGA, ward) and compares against the caller's profile. No role-to-office mapping
table exists, so nothing can drift out of sync with the geography.

Consequences worth knowing:

- A **national office (President) is national-admin only**: containment returns false for everyone else.
- An **LG admin cannot touch a federal or senatorial constituency**, because it is normally larger
  than their LGA. They only get it if the constituency maps to exactly one LGA and is not ward-split.
- **Catalogue tables** (offices, parties, elections, constituencies) are world-readable and
  **national-admin-write-only**, via their own policies.
- **Reads are deliberately open**: any signed-in user may read `is_published` candidacies in any
  geography, because members were asked to be able to look at other areas. Unpublished drafts are
  visible only to admins who could edit them.
- Candidacy writes go through the **caller's** Supabase client, not the service role, so RLS is the
  actual gate. The service role touches only the photo object in storage.

## Authentication & sessions

- Supabase Auth issues sessions stored in cookies via `@supabase/ssr`.
- `proxy.ts` refreshes the session on each request and redirects unauthenticated users away
  from protected route groups.
- Members do **not** self-register — accounts are created by Leaders. There is no public
  sign-up path for members.

## Secrets & keys

| Secret | Exposure | Rule |
|--------|----------|------|
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client OK | Constrained by RLS. |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | Bypasses RLS — never send to client; use sparingly. |
| `VAPID_PRIVATE_KEY` | **server only** | Signs push messages. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | client OK | Public by design. |

Secrets live in `.env.local` (git-ignored). `.env.example` documents required vars.

## Security headers

Enforced in `next.config.ts` per the Next 16 PWA guide:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- Strict CSP + `no-store` for `/sw.js`.

## Threat model (STRIDE, abbreviated)

| Threat | Example | Mitigation |
|--------|---------|-----------|
| **Spoofing** | Fake login / session theft | Supabase Auth, httpOnly cookies, session refresh in `proxy.ts` |
| **Tampering** | Editing another member's record | RLS scoping + server-side validation |
| **Repudiation** | Admin denies an action | Activity/audit logs of admin actions |
| **Information disclosure** | Leader reading other leaders' members | RLS row scoping; least-privilege reads |
| **Denial of service** | Abuse of registration/push | Rate limiting (planned), input caps |
| **Elevation of privilege** | Member acting as admin | Role checks in DB **and** server; never trust the client |

## Privacy

- Collect only what membership administration requires.
- Opt-out leads to permanent deletion after the retention step.
- Membership numbers are immutable identifiers, not secrets, but treated as PII in context.

## Key security invariants (must always hold)

1. No query path returns rows outside the caller's scope (guaranteed by RLS).
2. The service-role key never reaches the browser.
3. Every mutation is validated server-side before the DB call.
4. Membership numbers cannot be changed after issue.
5. Duplicate registrations are rejected at the database level.
6. **Partition isolation** (CR-0026): no RLS-mediated query path crosses the `partner_id`
   partition. A core admin sees only `partner_id IS NULL`; a partner admin sees only its own
   partition; no partner sees another. The named exceptions are `SECURITY DEFINER` helpers
   (`movement_member_count()`, which returns a single cross-partition aggregate and no rows;
   `verify_kym_code()`, scoped to the caller's own partition; `identity_registration_status()`,
   which returns only a coarse taken/available bucket) and deliberate
   super-admin / service-role paths (the onboarding VIN dedupe, the global NIN/VIN uniqueness
   existence-check, and the admin-client per-partner tally).
7. **`partner_id` is immutable** after insert: a row's partition is fixed at registration.
8. **A deactivated partner cannot grow**: `partners.status = 'inactive'` blocks every new
   `members` / `profiles` row in that partition (DB trigger), while leaving its existing data
   and its members' logins untouched.
