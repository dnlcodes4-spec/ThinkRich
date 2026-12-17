# ADR-0020: The service role is used only for listed reasons

- **Status:** Accepted
- **Date:** 2026-12-18
- **Deciders:** DNLCodess
- **Supersedes / Superseded by:** none

## Context

Authorization is meant to live in Postgres (RLS). The architecture review of 2026-12-15 (F1)
found that the common pattern had become: read through the user's session as a scope check,
check the role in TypeScript, then write with `createAdminClient()`, which bypasses RLS. "Can see
it" had quietly become "can change it", and each copy of the TypeScript check could drift from
the policy (F6 was such a drift: partner admins' accounts joined the core movement).

Most of those writes have since moved into the database: change requests (0062), the opt-out
lifecycle (0063), notification read-state (0062), and the area checks (0069). What remains uses
the service role for reasons that RLS cannot serve. Nothing stops the next feature from adding a
new bypass, though.

## Decision

`createAdminClient()` (the service role) may be used only for these reasons:

1. **Auth admin API**: create a login, ban, reset a password, delete a login. Only the service
   role can call it.
2. **Storage** operations the user's session cannot do (signed URLs, writing a member's photo).
3. **System side effects** that are not the user's authority: activity log, notifications, push
   subscriptions, and finishing a deleted member's erasure (`lib/erasure.ts`).
4. **Cross-partition reads** that a role may see only as a total (prefer a SECURITY DEFINER count
   function, as `movement_member_count()` does).
5. **A write with no user** (the anonymous partnership form; the dev-only bootstrap, blocked in
   production).

A user-initiated change to a row's state is never one of these. It goes through RLS (an
`update` policy) or an RPC that checks role and scope in the same transaction. When a
service-role insert is unavoidable (a new staff profile needs its login created first), the
action must first ask the database's own predicate (`can_create_profile`, 0069), so the rule is
not copied into TypeScript.

The rule is enforced in review by a lint allowlist: importing `createAdminClient` is an error
outside the files listed in `eslint.config.mjs`. Adding a file to that list is a visible change
that must cite one of the five reasons.

## Options considered

1. **Allowlist plus written reasons (chosen).** Cheap, visible in every diff, and matches what
   the code does today. Cons: a file on the list can still add a new, unjustified use; review
   has to catch that.
2. **Remove the service role from the app entirely** (Auth admin calls through an Edge
   Function). Strongest. Cons: a second deployable for a handful of calls; storage and system
   writes would need the same treatment.
3. **No rule.** The state the review found; rejected.

## Consequences

- New features default to RLS or an RPC; a service-role write needs a reason and an allowlist
  edit, both reviewed.
- The allowlist is per file, not per call: it narrows where to look, it does not prove each use.
- `docs/architecture/overview.md` describes this model (it fixes review F5).
