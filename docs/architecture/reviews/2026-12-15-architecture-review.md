# Architecture review: write-path authorization (2026-12-15)

- **Status:** Open. Findings recorded, nothing fixed yet.
- **Reviewed at:** branch `dev`, commit `b53b0a1`
- **Scope:** `app/`, `lib/`, `supabase/migrations/` (57 migrations), `docs/architecture/`
- **Method:** reading code plus grep counts (tests excluded). Counts are pattern matches, so treat
  them as approximate.

## Summary

The architecture docs (ADR-0005, `security-model.md`, `overview.md`) say Postgres RLS is the
authorization boundary for everything. **That holds for reads. For writes it mostly does not.**
About 30 server files check the role in TypeScript and then write with the service-role client,
which skips RLS entirely. Three workflow tables have no write policies at all. Most of the other
problems below come from this one.

| Metric | Value |
|---|---|
| Service-role client call sites (`createAdminClient` / `tryCreateAdminClient`) | 46, in 30 files |
| Writes made through the service role | ~65, in 23 files |
| `.rpc()` calls from the app | 6 |
| SQL test files (RLS and invariants) | 14 |
| Action test files that cover a service-role write path | 3 |
| `auth.getUser()` calls in `app/` | 62 |
| `from("profiles")` reads in `app/` | 84 |
| Files with TypeScript role comparisons | 27 |

## Findings

### F1. Write authorization lives in TypeScript, not the database (structural)

- `notifications`, `change_requests` and `opt_out_requests` have **SELECT policies only**
  (`grep "create policy" supabase/migrations`). Every write to them goes through the service role.
- `members` and `profiles` do have update policies, but lifecycle, photo and status changes
  bypass them anyway.
- The common pattern: read through the user client (RLS) as a scope check, check the role in
  TypeScript, then write with `createAdminClient()`. "Can see it" has quietly become "can change it".
- Example, `app/app/members/detail-actions.ts` `reviewChangeRequest`: a TS role gate
  (`isNationalTier || isPartnerScoped || state_admin`), an RLS read of `change_requests`, then
  `admin.from("members").update({ [req.field]: req.new_value })`.
- Impact: ADR-0005 and security invariant #1 say a bug in the app cannot touch out-of-scope rows.
  On these paths, it can. Every partner-partition rule (ADR-0018) has to be restated by hand in
  the TS guards, and the per-role RLS matrix (T-099) does not exercise them. The security
  model already concedes this by wording invariant #6 as "no *RLS-mediated* query path".

### F2. No transaction boundary for multi-step writes (structural)

- Workflows run as sequences of separate PostgREST calls with no transaction.
- `reviewChangeRequest` applies the field, then marks the request approved in a second call.
  The status update does not filter on `status = 'pending'`, so two reviewers acting at once can
  both apply it. If the second call fails, the member has changed but the request still shows as
  pending.
- `app/app/members/lifecycle-actions.ts` chains about 12 service-role writes (freeze member,
  insert opt-out request, reactivate, resolve, notify) with the same exposure.
- `public.move_member_to_partition` already shows the right pattern (one RPC, authorization
  inside, atomic). It just isn't the default.

### F3. No caller layer: identity and role are re-derived everywhere (significant)

> **Update 2026-12-16: started, still faulty.** This caused a live bug: right after sign-in a
> failed profile read was dropped and became a role (member home for a super admin, "cannot
> create accounts"). Root cause confirmed in the Supabase edge logs: PostgREST rejects tokens
> 1-2 s old with `PGRST303` (9 times in 24 h, all on the first `profiles` read after a sign-in or
> refresh). `lib/auth/caller.ts` (`getCaller()`, retry x3, error never becomes a role) now
> serves the `/app` layout, home, new-account and register (branch `fix/caller-session-errors`).
>
> **The architectural fault remains while separate lookups exist.** There is no single source of
> truth for "who is the caller" inside the app: the `profiles` row is the truth, but every
> component asks again. Measured on 2026-12-16:
>
> - ~1,290 calls to `/auth/v1/user` vs ~180 `profiles` reads in 24 h.
> - ~30 Auth calls in the 5 s after one sign-in (proxy + layout + page + sub-components, times the
>   ~17 prefetched sidebar links).
> - Each separate lookup is another chance to land in the PGRST303 window, and the layout and the
>   page could disagree in the same render.
>
> **Terminal work to finish F3:**
>
> 1. Move the remaining ~58 `getUser()` + `profiles` preambles (pages and Server Actions) onto
>    `getCaller()`. Actions need a variant that returns an error state instead of throwing.
> 2. Swap `getUser()` for `getClaims()` inside `getCaller()` and `updateSession()`. The project
>    signs with ES256 keys, so claims verify locally with no Auth round trip.
> 3. Stop the proxy and the page both validating the session: let `getCaller()` reuse what the
>    proxy established, or accept the proxy as an optimistic check only (it already is).
> 4. Add a lint rule that blocks `auth.getUser()` and direct `from("profiles")` caller reads
>    outside `lib/auth/`, so the duplication can't come back.
> 5. Generate or test `ROLE_RANK` against `private.role_rank` (below).
> 6. The layout's other reads (`partners`, `members`, `notifications`) still drop their
>    `error`. A failed `partners` read makes the suspended-partner wall **fail open**
>    (`partnerSuspended = false`); a failed `members` read shows staff a false "complete your
>    membership" prompt. Same bug class: treat an error as unknown, not as a value.
> 7. Raise PGRST303 with Supabase support (example request `01a27dff-f685-7ecd-8699-0ffe610e0f62`,
>    2026-12-16 08:37:36Z). Keep the retry either way.

- 62 `auth.getUser()` calls and 84 `profiles` reads. Each action writes its own preamble:
  `caller()` in lifecycle-actions, `requireSuperAdmin()` in partners/[id], `requireNonMember()`
  in vin-check, or inline.
- `ROLE_RANK` in `app/app/admin/new-account/tiers.ts` is a hand copy of `private.role_rank`.
  Its own comment records a previous drift (the old `NEXT_TIER` table).
- `lib/auth` with `requireRole()`, which `overview.md` and `security-model.md` both describe,
  does not exist.

### F4. One person, two rows (cost, not a bug)

- A person's data is split between `profiles` (login, role, admin scope) and `members` (home
  registration). Geography, `vin_id` and `partner_id` sit on both, kept in step by
  `sync_member_profile_scope` and app code.
- ADR-0016 accepted this on purpose, and it's defensible: admin scope and home ward really are
  different facts. It does double the places a partition or geography rule must hold, and it's
  part of why scope policies have been dropped and recreated four times (0011, 0037, 0038, 0046).
- No action now. Revisit when the next identity change comes in.

### F5. `overview.md` describes a different app (doc drift)

- It lists route groups `(public)`, `(member)`, `(admin)` and modules `lib/auth` and `lib/card`.
  None exist: routes live under `app/app/*` (one tree, 77 route folders).
- It states that Server Actions "call Supabase with the user's session (RLS applies)". F1 shows
  that is not the default.

## Triage of service-role use (first pass, confirm per call site)

| Reason | Where | Verdict |
|---|---|---|
| Auth admin API (create user, ban, reset password) | provision-login, new-account, team, partners, dev/national-admins | Keep. Only the service role can do this. |
| Storage (signed URLs, photo upload) | profile page, members/[id] page, detail-actions | Keep, or move to storage RLS later. |
| Anonymous intake | think-winners/actions (partnership form) | Keep. Already documented. |
| Cross-partition aggregates | admin/states page, partners pages | Keep, but prefer SECURITY DEFINER count functions like `movement_member_count()`. |
| System writes | `lib/activity.ts`, `lib/notify.ts`, `lib/push.ts` | Keep. These are side effects, not user authority. |
| Workflow state changes | change requests (submit, approve), opt-out freeze, reactivate and delete | **Move** to RPCs that check role and scope in one transaction. |
| Missing UPDATE policy | notifications mark-read | **Move.** Add an update policy where `user_id = auth.uid()`, then use the user client. |
| Row updates that already have a policy | member photo path, profile status | **Check** whether `members_update` / `profiles_update` already allow it. If so, drop the service role. |

## Service-role writes per file (pattern count)

| File (under `app/`) | Writes |
|---|---|
| `app/members/lifecycle-actions.ts` | 12 |
| `app/members/provision-login.ts` | 8 |
| `dev/national-admins/actions.ts` | 6 |
| `app/admin/partners/[id]/actions.ts` | 4 |
| `app/admin/new-account/actions.ts` | 4 |
| `app/members/detail-actions.ts` | 3 |
| `app/admin/team/actions.ts` | 3 |
| `app/admin/partners/new/actions.ts` | 3 |
| `app/admin/candidates/actions.ts` | 3 |
| `app/account/membership-actions.ts` | 3 |
| `app/account/actions.ts` | 3 |
| `app/notifications/push-actions.ts` | 2 |
| `app/notifications/actions.ts` | 2 |
| `app/admin/vin-check/actions.ts` | 2 |
| `app/profile/change-request-actions.ts` | 1 |

## What is sound

- The geography model (State, LGA, Ward, Polling Unit) and the constituency overlay that doesn't nest in it.
- Scope rules live in a few `private.*_in_scope` functions instead of being spread across policies.
- The `partner_id IS NOT DISTINCT FROM private.current_partner_id()` predicate is a clean way to add tenancy, and it's tested in SQL.
- Invariants (immutable membership number, immutable `partner_id`, globally unique NIN/VIN) are enforced by triggers and keys.
- ADRs, CRs and SQL tests are in good shape.

## Recommended direction

Fix it in place, one workflow at a time. Don't rewrite.

1. **ADR:** the service role is allowed only for the five legitimate reasons in the triage
   table. Rewrite `overview.md` to match the code (fixes F5).
2. **Lint:** `no-restricted-imports` on `@/lib/supabase/admin`, with an allowlist of files.
3. **Pilot:** notifications mark-read. Add the update policy, delete the admin client. About an
   hour, and it proves the pattern.
4. **Corrections:** `submit_change_request` / `review_change_request` RPCs with a
   `status = 'pending'` guard, plus SQL tests in the role matrix (fixes F1 and F2 there).
5. **Opt-out lifecycle:** freeze, reactivate and delete as RPCs. Removes about 12 non-atomic writes.
6. **Caller layer:** one `lib/auth/caller.ts` wrapped in React `cache()`. Generate `ROLE_RANK`
   from the DB, or check it against the DB in a test (fixes F3).

Rejected alternative: a central TypeScript policy layer (`can(user, action, row)`). It would make
the TS/SQL split permanent, and the partner partition would have to be kept in sync in two
languages.

## Artifacts

- Review page: https://claude.ai/artifact/2rfpQtWbbkwgVPRvsksJCp
- Architecture map: https://claude.ai/artifact/QBJQYvq1Rq7K4gL3YeZXtQ
