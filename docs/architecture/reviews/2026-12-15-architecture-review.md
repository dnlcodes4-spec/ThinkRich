# Architecture review: write-path authorization (2026-12-15)

- **Status:** Open. F3 partly fixed (#99), F6 fixed. F1/F2 fixed for corrections and notifications (0062) and the opt-out lifecycle (0063); the "check" rows of the triage table remain. F7 and F8 open.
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

Update 2026-12-16: F6 to F8 extend the review beyond write authorization: a partner-partition
bug (F6), rules duplicated between TypeScript and SQL (F7), and database load (F8, about 80% of
query time comes from one uncached home-page function made slow by per-row permission checks).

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

**Partly fixed 2026-12-16 (0062).** Notifications: a user may set `read_at` on their own rows
(column grant plus an own-row update policy); mark-read no longer uses the service role.
Corrections: `submit_change_request()` files against the caller's own active member row, and
`review_change_request()` checks role and scope with the same `private.member_visible` predicate
as the select policy. Both are SQL-tested in `supabase/tests/change_requests_rpc_test.sql`. The
opt-out lifecycle followed in 0063 (see F2). The "check" rows of the triage table are still open.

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

**Corrections fixed 2026-12-16 (0062).** A review locks the request, requires it to still be
pending, and writes the value and the decision in one transaction; a second reviewer gets
"not pending".

**Opt-out lifecycle fixed 2026-12-16 (0063).** `request_opt_out`, `cancel_opt_out`,
`reactivate_member` and `delete_member` each check the caller (own row, or staff role plus
`private.member_visible` scope) and make all their database writes in one transaction. The
retention window moved into SQL. Only the Storage photo and the Auth user are removed by the app,
after the commit. Found on the way: deleting the member record of a staffer tried to delete their staff login too
(blocked part-way for a self-registered staffer); now a staff login is only unlinked. Still open:
if removing the Storage photo or the Auth user fails after the commit, nothing retries it; it is
logged with the path or user id for a manual finish. A "pending erasure" queue would close it. **Closed 2026-12-18 (0070):** `delete_member` queues the photo and login in its own transaction; `lib/erasure.ts` drains the queue after each deletion and daily from `/api/cron/erasures`, with growing waits and a logged give-up after 8 attempts. A security review of 0063 then found that staff
could rewrite `members.user_id` through `members_update` and so aim a deletion at someone else's
login. 0064 makes the link immutable for API roles and has `delete_member` remove a login only
when it is a member-role profile visible to the caller. A second review found the link could
still be set on INSERT; 0065 closes that. The guarantee is now that only the service role and
SECURITY DEFINER functions write `members.user_id`; the profile_visible check is a second layer,
not proof of ownership, since a login's geography mirrors its member row. Tested in `supabase/tests/opt_out_lifecycle_test.sql`.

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
> 1. **Done 2026-12-16:** every page and action uses `requireCaller` / `callerForAction` / `getCaller`. Move the remaining ~58 `getUser()` + `profiles` preambles (pages and Server Actions) onto
>    `getCaller()`. Actions need a variant that returns an error state instead of throwing.
> 2. **Done 2026-12-16 for the proxy** (`getClaims()`); `getCaller()` keeps one Auth-server check per request. Swap `getUser()` for `getClaims()` inside `getCaller()` and `updateSession()`. The project
>    signs with ES256 keys, so claims verify locally with no Auth round trip.
> 3. **Done 2026-12-16:** one Auth-server call per request; the proxy verifies locally. Stop the proxy and the page both validating the session: let `getCaller()` reuse what the
>    proxy established, or accept the proxy as an optimistic check only (it already is).
> 4. **Done 2026-12-16** for `auth.getUser()` (`eslint.config.mjs`). Add a lint rule that blocks `auth.getUser()` and direct `from("profiles")` caller reads
>    outside `lib/auth/`, so the duplication can't come back.
> 5. Generate or test `ROLE_RANK` against `private.role_rank` (below). **Done 2026-12-16:** `lib/sql-parity.test.ts`.
> 6. **Done 2026-12-16.** The layout's other reads (`partners`, `members`, `notifications`) still drop their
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

**Fixed 2026-12-18:** `overview.md` rewritten from the code, and ADR-0020 fixes when the service
role may be used, enforced by a lint allowlist in `eslint.config.mjs`.

- It lists route groups `(public)`, `(member)`, `(admin)` and modules `lib/auth` and `lib/card`.
  None exist: routes live under `app/app/*` (one tree, 77 route folders).
- It states that Server Actions "call Supabase with the user's session (RLS applies)". F1 shows
  that is not the default.

### F6. "Give app access" ignores the partner partition (security bug, fix first)

Added 2026-12-16. Verified against the code and production. **Fixed 2026-12-16** (branch
`fix/partner-id-give-app-access`): `partner_id` stamped, ceiling, community and suspended
checks, 8 action tests. The lasting fix (one account-creation path) is still F7 item 1.

- The rule in SQL: `profiles_insert` (`0046_partner_rls.sql:148`) requires
  `partner_id is not distinct from private.current_partner_id()`.
- The copy in TypeScript: `app/app/admin/new-account/actions.ts` reads the caller's
  `role, state_id, lga_id, ward_id, polling_unit_id` (line 66), never `partner_id`. The
  containment check (lines 160-164) compares geography only, and a partner admin has none. The
  insert (line 204) runs on the service role, so the SQL rule never applies, and it never sets
  `partner_id`.
- Effect: an account a partner admin creates gets `partner_id = NULL` and joins the core
  movement. It also skips the partner's state ceiling, because `enforce_partner_ceiling` returns
  early when `partner_id` is null (`0049`). If the account is a state admin, `openStateFor`
  then opens a core state.
- Partner admins reach this page: `nav.ts` gives them `COORDINATOR_BASE`, which includes
  "Give app access".
- Exposure on 2026-12-16: production has one partner admin. No partner admin has created an
  account yet, so nothing has leaked.
- `docs/architecture/security-model.md:99-102` claims the opposite, that partner-created
  accounts stay inside the partition.
- Compare `app/app/register/actions.ts:247` and `lib/partner-provisioning.ts`, which do stamp
  `partner_id`. Account creation is written out four times, and one copy forgot. This is F1 and
  F7 causing real harm.

**Fix:** stamp `partner_id: me.partner_id` on the insert, read it with the caller (`getCaller()`
already selects it), and add an action test for a partner admin. Then fix the security-model doc.
The lasting fix is F7 item 1.

### F7. The same rule is written in more than one place (single source of truth)

Added 2026-12-16. Found in one sweep of the codebase. Each item gives its locations. Items marked
**disagrees** are drifting already. The rest agree today and are kept in step only by hand.

**Already disagree**

1. **Account creation is copied four times.** **Fixed 2026-12-17:** one module, `lib/accounts.ts` (`claimVin`, `createAccount`, `resetToTemporaryPassword`), used by all four paths and both password resets; `partner_id` is a required field of its input type. The profile insert stays a service-role write, guarded by the existing triggers (ceiling, scope-matches-role, inactive partner); an RPC was not needed once there is one copy. The steps (save the VIN, create the login, insert
   the profile, roll back on failure) appear in `new-account/actions.ts:183-204`,
   `lib/partner-provisioning.ts:58-86`, `dev/national-admins/actions.ts:70-76` and
   `members/provision-login.ts:50`. Only one copy sets `partner_id` (F6). **Disagrees.**
   Fix: a single `create_staff_account` path. The profile insert and its checks go in one RPC.
   The Auth admin call stays in TypeScript, but there is only one copy of it.
2. **Two `roleLabel` functions.** **Fixed 2026-12-16** (one vocabulary in `lib/terms.ts`; `badge.tsx`'s gallery-only vocabulary remains). `lib/terms.ts:9-23` says it is the single source of
   terminology and gives "Ward Coordinator". `app/app/admin/new-account/tiers.ts:88` returns
   `role.replace(/_/g, " ")`, which gives "ward admin". The team page, change-role button, KYM
   and role actions use the second one. A third, stale vocabulary is in
   `components/ui/badge.tsx:3-12` (`national | state | lg | unit`). **Disagrees on screen.**
   Fix: delete the `tiers.ts` copy and the badge vocabulary, and use `lib/terms.ts` everywhere.
3. **Membership number format.** **Fixed 2026-12-16:** partner numbers split before the LGA segment like core ones; they had been cut off with an ellipsis. SQL generates it: partner numbers have 5 parts
   (`0047_partner_membership_numbers.sql:55-59`). `lib/membership-card.ts:98-105` hard-codes
   4 parts. **Disagrees:** every partner card falls back to one shrunken line. Fix: parse by
   splitting before the last two segments, with a test for both formats. Better still, have SQL
   return the display split.
4. **Opening and closing a state follow different rules.** The 0031 trigger closes a state when
   its last active `state_admin` goes. App code opens it, in only two places
   (`new-account/actions.ts:229`, `members/role-actions.ts:160`). Reactivating a state admin
   (`admin/team/actions.ts:40`) does not reopen the state. The manual toggle
   (`admin/states/actions.ts:28-31`) can close a state that still has an admin, which
   contradicts `data-model.md:53`. **Disagrees.** Fix: one trigger that both opens and closes.
   **Decided and fixed 2026-12-16** (0061): any state admin, core or partner, opens the switch;
   a manual close is a recorded override (`closed_by_admin`) appointments respect;
   reactivating a state admin reopens the state. Original question (raised by the F6 fix): a partner's state admin opens the shared
   `states.is_active` flag for everyone, and the close trigger counts partner state admins too.
   Decide whether a partner appointment should open a state for core registration.
   Then decide whether a manual close is an override (store it as its own column) or not allowed.
5. **Role groups are listed by hand.** **Fixed 2026-12-17:** `lib/roles.ts` holds the one rank table (pinned to `private.role_rank`); `isCoordinator`, `isNationalTier` and `ROLE_ORDER` are derived from it, `lib/roles.test.ts` pins each role's groups, and the nav `switch` is exhaustive so a new role is a type error. (The register message was fixed 2026-12-16.) `lib/terms.ts:27-36` (`isCoordinator`), `:47`
   (`isNationalTier`), `tiers.ts:71-81` (`ROLE_ORDER` repeats `ROLE_RANK`), and
   `components/app-shell/nav.ts:101-133`. `register/actions.ts:184` checks
   `role === "national_admin"` instead of `isNationalTier`, so a super admin gets "Your state is
   not active yet". **Disagrees.** Fix: derive every group from one rank table that is checked
   against `private.role_rank` in a test (F3 item 5).
6. **Correction fields.** **Fixed 2026-12-16** (0060 plus `change-request-fields.test.ts`). `app/app/members/change-request-fields.ts:1` says it must match the
   DB check, but `0011_change_requests.sql:20` still allows `'vin'`, which the app deliberately
   refuses. **Disagrees** (the database accepts what the app refuses). Fix: a migration that
   removes `vin` from the check, plus a test comparing the two lists.

**Agree today, will drift**

7. **Area checks repeated in TypeScript.** **Fixed 2026-12-18** (0069): the four insert policies call one `private.*_insert_allowed` predicate each, and the app asks the same predicate through `can_create_profile`, `can_register_member`, `can_add_ward` and `can_add_polling_unit` before it writes. New account matters most: its profile is a service-role insert, so this check is its only guard. `area_checks_test.sql` proves the app's answer equals the insert's, partner cases included. `register/actions.ts:169-173`,
   `geography/add-ward/actions.ts:66`, `geography/add-unit/actions.ts:75` and
   `new-account/actions.ts:160-164` copy `private.*_in_scope` by hand, and none considers
   `partner_id`. Fix: call the SQL function through an RPC (`private.can_act_in(...)`), or move
   the write behind RLS (F1).
8. **`profiles.status` vocabulary.** **Fixed 2026-12-16** (0060, `profiles_status_allowed`). `0004_identity.sql:24` stores it as free `text` with no
   check. `'inactive'` is a literal in `team/actions.ts:40` and in the 0031 trigger. Fix: a check
   constraint or an enum.
9. **Activity action keys.** **Pinned 2026-12-16** by `lib/sql-parity.test.ts`. `lib/activity-meta.ts:9` says it is the single source, but the 0031
   trigger writes `'state.deactivated'` as a literal into free `text` (`0015:24`). Fix: a check
   constraint, or a test that every key used in SQL is listed in `activity-meta.ts`.
10. **Validation copied between TypeScript and SQL.** **VIN, phone and partner code pinned 2026-12-16** by `lib/sql-parity.test.ts`. **Phone constraints validated 2026-12-17** (0067), and `partnership_requests.phone` got the same check. VIN (`lib/vin.ts:18-24` and `0057:15`),
    phone (`lib/phone.ts:16` and `0032:22,26`), partner code
    (`lib/partners.ts:28` and `0045:36`) and partner name length (`lib/partners.ts:39,51` and
    `0045:33`). Fix: one test file that runs the same valid and invalid cases against the Zod
    schemas and the SQL constraints. Validate the phone constraints.
11. **Full name rule repeated six times** **Fixed 2026-12-17:** `lib/full-name.ts` (`fullNameField`, 2 to 120 characters) used by all six forms; migration 0066 adds the same bounds as checks on members, profiles and candidacies, pinned by `lib/sql-parity.test.ts`. (`min(2)`, no maximum, no SQL check):
    `register-form.ts:14`, `membership-form.ts:16`, `new-account/actions.ts:26`,
    `candidates/actions.ts:24`, `dev/national-admins/actions.ts:31`, `partners.ts:32`. Fix: one
    `fullName` schema in `lib/`, plus a SQL length check.
12. **Partnership-request phone breaks the phone rule.** **Fixed 2026-12-16** (optional, but validated and normalised by `lib/phone.ts`). `lib/partners.ts:61` accepts up to 50
    characters of free text and doesn't normalise it. Fix: use `lib/phone.ts`.
13. **Age cutoff.** **Fixed 2026-12-16:** date comparison as in SQL, boundary tests, and the private copy in `register/actions.ts` removed. `lib/age.ts:6-10` mixes UTC parsing with a local-time cutoff. It can
    disagree by one day with the SQL trigger (`0006:102`, `interval '18 years'`). Fix: compare
    dates as dates, with a boundary test.
14. **Enums typed by hand instead of taken from `Database["public"]["Enums"]`.** **Fixed 2026-12-17:** partner kinds, partnership-request statuses and the seat kinds are typed from the database enums (`Record<Enum, string>`, `satisfies`), and the seat labels live once in `lib/offices.ts`. "Senatorial district" and "Senate" were not a conflict: one names the area, the other the chamber.
    `lib/partners.ts:8-11,42,66-71`, `nav.ts:72`, `app/app/layout.tsx:35`,
    `app/app/page.tsx:33,376`, `members/[id]/move-member.tsx:12` and
    `partners/requests/actions.ts:13`. Constituency labels are defined twice with different
    wording (`lib/offices.ts:29` "Senatorial district" and `admin/candidates/areas/page.tsx:26`
    "Senate"). Fix: `Record<Enum, string>` label maps, so a new enum value fails the typecheck.
15. **Map joined to the database by state name** (`components/map/nigeria-map.tsx:138`, plus an
    alias in `scripts/build-nigeria-map.mjs:25`). Fix: join on state `code`. **Fixed 2026-12-17:**
    the build script takes each shape's code from geoBoundaries' ISO 3166-2 code and the map
    joins on it; labels show `states.name`. Doing so found that our Kebbi code (KB) is not ISO's
    (KE). It is baked into membership numbers, so the script keeps one explicit override, and
    `lib/geo/nigeria-states.test.ts` fails if the shapes' codes ever differ from the seeded ones.
16. **Secrets protected by comments only.** **Fixed 2026-12-17:** `server-only` guards the five modules (2026-12-16), and `lib/env.server.ts` validates `SUPABASE_SERVICE_ROLE_KEY` and the VAPID pair; a lint rule bans reading them anywhere else. No file imports `server-only`, so
    `lib/supabase/admin.ts`, `lib/push.ts`, `lib/notify.ts`, `lib/activity.ts` and
    `lib/states.ts` would build if a client component imported them. `lib/env.ts` validates only
    the public variables, and `SUPABASE_SERVICE_ROLE_KEY` and `VAPID_PRIVATE_KEY` are read
    ad hoc. Fix: `import "server-only"` in each of them, and a server env schema in `lib/env.ts`.

17. **The generated types were not applied to the Supabase clients.** Added 2026-12-16 and
    **fixed the same day.** `lib/supabase/{server,client,middleware,admin}.ts` created their
    clients without `<Database>`, so every query and `rpc()` result was `any` and the generated
    types checked nothing. Typing them surfaced 8 errors. One was a real bug: the voting reminder
    (`notifications/actions.ts`) still read `candidates`, which 0016 dropped, so it had failed
    silently since and never named the LG Chairman candidate. Two were inserts that rely on
    `BEFORE INSERT` triggers to fill a NOT NULL column (`wards.ward_number`,
    `constituency_wards.kind`), now cast with a comment. The rest were loose types in
    `lib/activity.ts`.

Not a problem: `lib/database.types.ts` is current. It was regenerated at 0056, and 0057 changed
only a check constraint.

### F8. Database load: per-row permission checks and uncached aggregates (performance)

Added 2026-12-16. Measured in production (`pg_stat_statements` since 2026-07-12,
`pg_stat_user_tables`, `EXPLAIN ANALYZE`).

**Where the time goes.** Queries run as `authenticated` have used about 6,180 s of database
time. The three most expensive queries are the three reads in `movementTotal`
(`app/app/page.tsx:184-193`), and together they are about **80%** of that time:

| Query (from `movementTotal`) | Calls | Mean | Total |
|---|---|---|---|
| `members` count, `status <> 'deleted'` | 2,225 | 895 ms | 1,990 s |
| `profiles` ids, `role <> 'member'` | 4,092 | 428 ms | 1,752 s |
| `members` user ids, not deleted, `user_id` set | 4,094 | 296 ms | 1,210 s |

The next tier is the members list and the stats page (150 to 260 ms each). On these tables, a
query should take about 1 ms.

**Cause 1: the permission rules re-run the caller lookup for every row.** **Fixed 2026-12-16 by
migration 0058** (`private.caller_ctx()`, read once per statement). `members_select` is
`private.member_in_scope(...)` and `profiles_select` is `private.profile_in_scope(...)`. Both
call `private.current_user_role()`, `current_partner_id()` and `current_*_id()`. Those are
`SECURITY DEFINER`, so Postgres cannot inline them and runs each one **per row**, and each one
reads `profiles`. Evidence:
- `profiles` has 22.6 million index scans and 1,140 rows.
- Counting 899 members as the super admin takes 228 ms and 3,152 buffer hits
  (`EXPLAIN ANALYZE`, 2026-12-16).
- The time grows with the number of members, so it gets worse as registration grows. Every
  scoped list, count and dashboard pays it.

Fix: work out the caller's context once per statement. Either wrap the helper calls in
`(select ...)` so Postgres evaluates them once as an InitPlan (the pattern Supabase recommends
for RLS performance), or pass one `private.caller_ctx()` row into the scope functions. Keep the
predicate the same, and prove it with the existing SQL RLS tests before and after. Expect
10 to 100 times faster on every scoped read.

**Cause 2: aggregates are computed by pulling whole tables into the app.** **Home page fixed 2026-12-16
by migration 0059; stats page fixed 2026-12-17 by 0068** (`stats_overview()`, one call, under
the caller's RLS). The stats page was also a latent miscount: PostgREST returns at most 1000
rows, so past 1000 visible member records it would have under-counted silently. `movementTotal`
fetches every staff id and every onboarded member's `user_id` to de-duplicate them in JavaScript,
on every home page load. Its own comment says it "would move to an aggregate RPC". The home
page runs 21 queries. `app/app/stats/page.tsx:113` also pulls member and staff rows to aggregate
them. There are 19 `count: "exact"` calls in the app. Fix: one SQL function per figure, such as
`movement_total()` and `stats_for_scope()`, that counts in the database.

**Cause 3: nothing is cached.**
- The only use of a cache in the app is React `cache` in `lib/auth/caller.ts`. There is no
  `"use cache"`, `unstable_cache`, `cacheTag` or `revalidateTag`.
- Every navigation re-runs the layout's 4 reads (caller, partner, own member row, unread count)
  and the whole page.
- Reference data that hardly changes (37 states, 774 LGAs, about 8,800 wards, office types) is
  read again on each request. `states` has 16,549 sequential scans.
- The 40 `revalidatePath` calls invalidate per path, so they don't express "this data changed".

Fix, in order:
1. Cache reference data (states, LGAs, wards, office types) with `"use cache"` plus a tag.
   Invalidate the tag from the few actions that edit geography.
2. Cache the per-scope aggregates for a short time (for example 60 s), keyed by caller scope.
   Do this only after cause 2 is fixed.
3. Leave per-user data (own member row, notifications) uncached but cheap (cause 1).

Read the Next 16 caching guide in `node_modules/next/dist/docs/` before choosing the API.
Caching must key on caller scope, so one role never sees another role's cached figure.

**Cause 4: Auth calls.** The proxy and each page both validate the session through the Auth
server (about 1,290 `/auth/v1/user` calls a day). This is covered by F3 items 2 and 3
(`getClaims()`, validate once).

**Not a problem: writes.** Inserts and updates are small, and the largest is the 686
registrations (mean 41 ms). The one outlier, 26,379 updates on `wards`, comes from migration
backfills (0027, 0036), not from the app. The load is from reads.

**Order:** fix cause 1 first. It is the largest gain, it is one migration, and the SQL tests
already cover it. Then cause 2, then cause 3.

## Triage of service-role use (first pass, confirm per call site)

| Reason | Where | Verdict |
|---|---|---|
| Auth admin API (create user, ban, reset password) | provision-login, new-account, team, partners, dev/national-admins | Keep. Only the service role can do this. |
| Storage (signed URLs, photo upload) | profile page, members/[id] page, detail-actions | Keep, or move to storage RLS later. |
| Anonymous intake | think-winners/actions (partnership form) | Keep. Already documented. |
| Cross-partition aggregates | admin/states page, partners pages | Keep, but prefer SECURITY DEFINER count functions like `movement_member_count()`. |
| System writes | `lib/activity.ts`, `lib/notify.ts`, `lib/push.ts` | Keep. These are side effects, not user authority. |
| Workflow state changes | change requests (submit, approve), opt-out freeze, reactivate and delete | **Move** to RPCs that check role and scope in one transaction. Done: change requests (0062), opt-out lifecycle (0063). |
| Missing UPDATE policy | notifications mark-read | **Done (0062).** Own-row policy on `read_at` only; the user client does it. |
| Row updates that already have a policy | member photo path, profile status | **Check** whether `members_update` / `profiles_update` already allow it. If so, drop the service role. |

## Service-role writes per file (pattern count)

| File (under `app/`) | Writes |
|---|---|
| `app/members/lifecycle-actions.ts` | 0 (was 12, 0063; Storage and Auth cleanup remain) |
| `app/members/provision-login.ts` | 8 |
| `dev/national-admins/actions.ts` | 6 |
| `app/admin/partners/[id]/actions.ts` | 4 |
| `app/admin/new-account/actions.ts` | 4 |
| `app/members/detail-actions.ts` | 1 (was 3, 0062; the photo path remains) |
| `app/admin/team/actions.ts` | 3 |
| `app/admin/partners/new/actions.ts` | 3 |
| `app/admin/candidates/actions.ts` | 3 |
| `app/account/membership-actions.ts` | 3 |
| `app/account/actions.ts` | 3 |
| `app/notifications/push-actions.ts` | 2 |
| `app/notifications/actions.ts` | 0 (was 2, 0062) |
| `app/admin/vin-check/actions.ts` | 2 |
| `app/profile/change-request-actions.ts` | 0 (was 1, 0062; one service-role read finds reviewers to notify) |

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

Added 2026-12-16, in priority order:

7. **F6 now:** stamp `partner_id` in "Give app access", with a partner-admin test. Small and
   urgent.
8. **F8 cause 1:** hoist the caller context out of the per-row RLS functions. One migration,
   covered by the SQL tests, and it removes most of the database load.
9. **F8 causes 2 and 3:** aggregate RPCs for the home and stats figures, then tag-cached
   reference data.
10. **F7 items 1 to 6** (the copies that already disagree), then items 7 to 16 (the drift risks),
    each with a test that pins the TypeScript copy to the SQL source.

Rejected alternative: a central TypeScript policy layer (`can(user, action, row)`). It would make
the TS/SQL split permanent, and the partner partition would have to be kept in sync in two
languages.

## Artifacts

- Review page: https://claude.ai/artifact/2rfpQtWbbkwgVPRvsksJCp
- Architecture map: https://claude.ai/artifact/QBJQYvq1Rq7K4gL3YeZXtQ
