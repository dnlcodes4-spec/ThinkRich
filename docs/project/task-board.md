# Task Board

The tactical, in-repo Kanban board — the current source of truth for what's being worked on.
It graduates to GitHub Issues/Projects once a remote exists (see
[ADR/roadmap](roadmap.md)); until then, we manage it here in version control.

**Task ID format:** `T-<nnn>`. Reference the ID in branch names, commits, and PRs.

**Columns:** Backlog → Ready → In Progress → In Review → Done.
A task enters **Ready** only when it meets the
[Definition of Ready](../engineering/definition-of-done.md#definition-of-ready), and **Done**
only when it meets the [Definition of Done](../engineering/definition-of-done.md#definition-of-done).

---

## 🔵 Backlog
_Not yet refined / not yet Ready._

### Admin search/filter audit (CR-0028 … CR-0033) — from owner platform testing, 2026-12-23

**CR-0028 — Admin list filtering, search & pagination (P1):**
- **T-115** — Reusable `AdminList` shell: filter bar + results + keyset pagination (no silent caps). _(CR-0028)_
- **T-116** — Geographic scope filter on the roster (reuse `GeoPicker`; state → LGA → ward → PU), constrained to the caller's RLS scope. _(CR-0028)_
- **T-117** — Expand roster search beyond name/number to email, phone, NIN, VIN (coordinate index needs with T-137). _(CR-0028)_
- **T-118** — Status filter on the roster (active / frozen / deleted) + sortable columns. _(CR-0028)_
- **T-119** — Apply the pattern to Team (name search, geographic filter, pagination; remove the unbounded query). _(CR-0028)_
- **T-120** — Apply the pattern to Correction requests (status + geographic filter + pagination). _(CR-0028)_

**CR-0029 — Export filtered admin lists to CSV (P2, after CR-0028):**
- **T-121** — CSV export action for the roster: streams the caller's current filtered, RLS-scoped query. _(CR-0029)_
- **T-122** — "Export CSV" control on the roster (exports the active filter/scope, not just the visible page). _(CR-0029)_
- **T-123** — Log an `export` activity entry (actor + scope/filters + row count; never the PII itself). _(CR-0029)_
- **T-124** — Confirm exported-column policy with client (include/mask NIN & VIN?) and enforce it. _(CR-0029)_

**CR-0030 — Activity log search, date range & pagination (P2):**
- **T-125** — Pagination on the activity log (replace the 100-row cap with keyset paging). _(CR-0030)_
- **T-126** — Date-range filter (from/to) on the log. _(CR-0030)_
- **T-127** — Search by actor name / filter by actor; "activity for this subject" view. _(CR-0030)_
- **T-128** — Indexes to support log search/paging if query plans need them. _(CR-0030)_

**CR-0031 — Bulk actions on admin lists (P3, after CR-0028):**
- **T-129** — Multi-select on the roster (select filtered rows / "select all in scope"). _(CR-0031)_
- **T-130** — Bulk provision logins (reuse `provisionMemberLogin`; per-item result + one activity summary). _(CR-0031)_
- **T-131** — Bulk notify a filtered cohort (reuse the notification path; respects RLS scope). _(CR-0031)_
- **T-132** — Decide execution model (inline vs background) for large selections; ADR if background. _(CR-0031)_

**CR-0032 — Person lookup & complete erasure (P2, security-sensitive; ADR-0021):**
- **T-133** — Finalise [ADR-0021](../architecture/decisions/0021-data-subject-erasure-vs-anonymisation.md): erasure vs anonymisation policy, authorization, audit, retention (needs client sign-off). _(CR-0032)_
- **T-134** — Person lookup: find by name / membership number / email / phone / NIN / VIN, showing all linked records. _(CR-0032)_
- **T-135** — `erase_person` security-definer RPC: atomic multi-table purge, top-tier only, name-free audit entry, holds-members guard, pre-delete snapshot. _(CR-0032)_
- **T-136** — Admin erasure UI with explicit confirmation + "what will be removed" preview. _(CR-0032)_
- **T-137** — Supporting indexes for identifier lookup (shared with T-117). _(CR-0032)_

**CR-0034: Dashboard redesign (P1), in waves. [Design notes](../design/dashboard-shell-redesign.md):**
- **T-142**: Shell, person search, phone More page, sign-in page. Built and approved, in review (PR #160). _(CR-0034)_
- **T-143**: Shared parts and pop-ups: labels, form fields, one modal style, offline, failed and not-found pages. Built and approved, in review. _(CR-0034)_
- **T-144**: Homes, voters, requests, team, and app access on one page. Homes and the map are in review (#162). The voters list and the voter page are in review (#163). Correction requests are approved, in review. Team is approved, in review. Deleting a leader who has voters is approved, in review (CR-0035). App access on one page is approved, in review. _(CR-0034)_
- **T-145**: Statistics, navy renumbering, 30-day count migration by state and LGA (then add the column to the homes), and an index on `members.created_at`. _(CR-0034)_
- **T-146**: Account, member, national and partner screens. _(CR-0034)_
- **T-147**: Stop preloading the public fonts on dashboard pages. _(CR-0034, ADR-0022)_
- **T-148**: Move voters to another leader without deleting anyone, and before a role change. The database function exists (0072); this is the screen. _(CR-0035)_

**CR-0033 — Data-quality views (P3):**
- **T-138** — "Data health" view scaffold (checks with counts + drill-in to affected rows). _(CR-0033)_
- **T-139** — Check: profile vs member geography mismatch (the Oyo/Ekiti case). _(CR-0033)_
- **T-140** — Check: active staff missing VIN / members missing phone; fold in the existing no-email view. _(CR-0033)_
- **T-141** — Check: frozen members past retention awaiting erasure (links to CR-0032). _(CR-0033)_

- **T-108** — End a suspended partner's live staff sessions. Today, deactivating a partner
  (T-106) blocks new writes and shows a suspension screen, but a partner staffer already signed in
  keeps a valid session until it expires; they only hit the wall on their next navigation and their
  next write already fails at the DB. Decide whether that is enough or whether deactivation should
  force sign-out. If forcing: options are a `proxy.ts` / layout check that revokes the session when
  the caller's partner is `inactive` (one extra profile+partner read per request, or cache it), or
  Supabase Auth admin `signOut` per staff user at deactivate time (bounded work, needs the staff
  list). Settle: existing sessions, and whether reactivation should notify the admins. _(CR-0026,
  T-106 follow-up)_
- **T-055** — Regression test pinning plural position holders: two `state_admin`s in one state, two
  `lg_admin`s in one LGA, two `unit_coordinator`s over one polling unit, plus the refusals that must
  survive (peer cannot update peer, no cross-scope or upward insert). Stops a later "tidy-up" adding
  a `unique (role, scope)` index and silently breaking the client's requirement. _(CR-0011)_
- **T-056** — Surface co-admins read-only on the Team page, and state the plurality invariant in
  `security-model.md`. RLS already permits the read; the gap is presentational. _(CR-0011 §3.1)_

- **T-054** — Arm logos in the arms explorer. Two of six exist (`TCMS_transparent.png` = the MCPS
  Cooperative arm; `BeRich_transparent.png` maps to no arm we list). **Not wired up deliberately:**
  both are red/blue/yellow shield-and-sunburst marks, one containing a stock handshake photo, and
  beside the green umbrella mark on an ink ground they read as clip art. Needs either a redraw in the
  umbrella palette or a client decision to accept the clash. Reasoning in `public/logos/CREDITS.md`.

- **T-005** — Membership card render + download. **Unblocked**: the client supplied the artwork on
  2026-07-29 (`public/cards/`). Superseded by **T-047 / T-048** _(CR-0009 §3.5)_.
- **T-025** — Notification toasts + remaining catalog (voting reminder N1, card-ready N5)
- **T-026** — Reward oversight (needs product definition)
- **T-031b** — **Finish the constituency mapping.** T-031 imported all 1,459 constituencies and
  senatorial LGA membership for 22 of 37 states. _(CR-0013.)_ Progress:
  1. ✅ **Federal constituency membership — 16 states done** (315 links, 3,556 wards, verified
     one-FC-per-ward) via `scripts/analyze-federal-constituencies.py` (maximal-munch). House of
     Reps now resolves there.
  2. a **reviewed LGA alias table** (~40 to 60 names) for the 15 states where the 2010 workbook and
     our 2015 LGA names disagree, unlocking Senate nationwide + 4 more federal states
     (Anambra, Bayelsa, Ondo, Oyo);
  3. the 17 **split-LGA** federal states and all **state constituencies** need ward-level data —
     handled by the in-app editor (**T-031c**), not this source.
  Start from `docs/project/data/constituencies/unresolved-review.json`.
- **T-031c** — **Manual constituency-membership editor.** Let a national admin attach the
  wards/LGAs of a constituency in-app. **UI-only**: schema, grants, RLS (`catalogue_write` =
  national_admin) and the enforce trigger (auto-fills `kind`, rejects cross-state) are already in
  place — verified live allow/deny 2026-08-03. Build a national-admin UI with the live coverage
  preview shared with T-029, plus a regression test in `supabase/tests/` mirroring the allow/deny
  check. Unblocks State Assembly + the split-LGA states. _(CR-0013 §4b; UI, visual sign-off.)_

## 🟡 Ready
_Refined, unblocked, ready to pull._

- **T-058** — Add a "Join the community" row (Telegram + WhatsApp links) to the Think-Winners
  landing footer in `app/think-winners/page.tsx`, styled to the existing navy/gold footer.
  **Acceptance:** both links present and correct (Telegram `https://t.me/+RN9Fxs0-4WBmNDdk`,
  WhatsApp `https://chat.whatsapp.com/Cmkg0QWIJtiExqVrj0rDzA`), `target="_blank"` +
  `rel="noopener noreferrer"`, WCAG AA contrast, verified light/dark + mobile/desktop, visual
  sign-off obtained before commit. _(CR-0012)_
- **T-059** — Add the same links as a "Join our community" block on `/app/account` (member app),
  styled to the app's existing theme tokens. **Acceptance:** same links/attributes as T-058,
  matches surrounding account-page layout, verified light/dark + mobile/desktop, visual sign-off
  obtained before commit. _(CR-0012)_
- **T-029** — Admin: design pass on scoped candidacy CRUD, plus national-admin catalogue
  management (offices, parties, elections, constituencies). Functional version exists; needs the
  design method + visual sign-off. _(CR-0007)_
- **T-030** — Member: design pass on the geography-driven candidate view. Functional version
  exists; needs the design method + visual sign-off. _(CR-0007)_

## 🟠 In Progress
_One person, one task at a time. Keep this column small._

- **T-111 / T-113** — Membership card prints the ward name, and card text fits real data
  (CR-0027), on `feat/cr-0027-card-ward-name`.
  _Done: WARD prints `wards.name`; per-character width estimate (`sansEm`) replaces the flat 0.5
  ratio for every row; values re-laid out to one size per card on a shared column, centred on
  their labels, wrapping instead of shrinking (CR-0027 §4a); truncation at a word only past any
  real name. Verified in Chrome against all 8,797 ward and 774 LGA names._
  _Outstanding: visual sign-off, PR._
- **T-114** — _(blocked on client)_ Request the membership card blank without printed labels, then
  draw the labels ourselves right-aligned so every value sits one equal gap after its label
  (CR-0027 §4a known limitation: the wide gap after "L.G:").
- **T-112** — _(later, optional)_ Retire `wards.ward_number` and its trigger once nothing reads it
  (CR-0027). Still written by the CR-0023 ward add; costs nothing to keep.

- **T-050 … T-053** — Leadership section on both landings + the President's profile page
  (CR-0010), on `feat/leadership-section-and-president-profile`.
  _Done: `lib/leadership.ts` content module with 13 tests; the `Leadership` section component,
  brand-parametrised and mounted on both landings with per-audience copy; `/leaders/president` as a
  full editorial page; "Leadership" added to the ThinkRich nav, which now also takes a `base` so its
  anchors work away from the landing. Client portraits cropped to five normalised 4:5 plates with
  the recipe recorded in `public/leaders/CREDITS.md`. Roster reading and the President's styling
  confirmed by the client. Lint, typecheck, 100 tests and the production build are green._
  _Two things the photographs forced, both in CR-0010 §9: the supporting band dropped from a 2+1+1
  layout to equal thirds because only one of the Vice President's two images is usable, and the
  President's spread was rebuilt (primary fills its column, second insets off the corner) after the
  side-by-side pair computed smaller than the portraits below it and inverted the hierarchy._
  _Outstanding: visual sign-off, then a clean second portrait of the Vice President and a
  watermark-free copy of the Secretary's photo from the client._

- **T-027 / T-028** — Elective-office model (CR-0007, ADR-0013), branch pending.
  _Done: migrations `0016`–`0018` applied (office catalogue, parties, elections, constituencies +
  membership, candidacies; containment RLS; `candidacies_for_geography()` /
  `candidacies_i_manage()`); `candidates` + `candidate_level` dropped (0 rows); types regenerated;
  app rewritten off the dropped table; resolver and scope triggers smoke-tested against live
  geography._
  _Outstanding: RLS tests per role per office type in `supabase/tests/`, and the UI design pass._
- **T-028** — RLS + resolver test suite for the elective-office model.
  _Done: `supabase/tests/elective_offices_rls_test.sql` walks every role against every office kind
  (including the three overlay shapes: single-LGA, multi-LGA, ward-split), plus catalogue
  write-protection, publication gating, the scope triggers, the resolver at ward/LGA/state, and the
  national-admin member paths. Passing, and it rolls back. It caught one real defect in its own
  expectations and one pre-existing bug in `rls_test.sql`, which counted all members and so broke
  once production held any._
- **T-031** — Import the INEC constituency delimitation.
  _Done: sourced INEC's own workbook, wrote `scripts/extract-constituencies.py` +
  `scripts/import-constituencies.mjs`, imported **1,459 constituencies** (109/360/990) and
  senatorial LGA membership for **22 of 37 states** (427 links, 5,017 wards resolving). Parse
  validated against per-state counts and the constitutional 24..40 rule; membership validated by
  exact partition of each state's LGAs. Remainder tracked as **T-031b**._
- **T-032** — Remove the stray `Seed LGA` row.
  _Done: migration `0020`. Counts now match the official 774 / 8,793 / 119,971 exactly._
- **T-033** — Unscope the National Coordinator across the app (CR-0007 §4a).
  _Done: they provision any role at any geography (was State Admin only), manage every tier on the
  Team page (was State Admins only), and register a member into any polling unit with optional
  leader attribution (migration `0019`, which also scoped the ≤10 cap to leaders). Ward admins
  gained the candidates screen. Verified under a real national-admin JWT._
  _Outstanding: the same RLS tests as T-028 should cover these paths._
- **T-034** — Host-based routing for the two-origin split (CR-0008, ADR-0014), branch
  `feat/two-origin-split`.
  _Done: `resolveOriginRoute` in `lib/origins.ts` is a pure routing table (`pass | redirect |
  rewrite`); `lib/origin-split.ts` turns it into responses; `proxy.ts` runs it ahead of
  `updateSession`. Config-driven via `NEXT_PUBLIC_APEX_HOST` / `NEXT_PUBLIC_THINK_WINNERS_HOST`,
  a no-op when either is unset, and unrecognised hosts (previews) are left unsplit. 40 unit tests.
  Verified against a production build by `Host`-header probes on both origins, including query
  preservation and the `public/think-winners/` asset collision._
- **T-035** — Think-Winners moves to the subdomain root; cross-origin links fixed.
  _Done: `thinkWinnersHref` / `apexHref` generate links from the same definition the proxy routes
  by, with a test asserting the two are inverse. Fixed the inverted "← ThinkRich" link in
  `nav.tsx`, which pointed at `/` and would have looped back on the new origin. Apex gained a
  "Member login" link (desktop nav + mobile menu). Per-subtree brand tokens unchanged._
- **T-036** — PWA rescoped to `/app`.
  _Done: registrar moved from the root layout into the app shell, its scope and the manifest's
  narrowed from `/` to `/app`, manifest re-branded to Think-Winners navy. No install base to
  migrate (client-confirmed 2026-07-29)._
- **T-037** — ADR-0014 + deployment runbook.
  _Done: [ADR-0014](../architecture/decisions/0014-two-origin-host-split.md) and
  [deployment.md](../engineering/deployment.md), the repo's first deployment doc: Vercel domains,
  Namecheap DNS records, the env-var contract, split verification, and the rollback path._
  _Outstanding for the CR: visual sign-off on both origins, then promote the 307s to 308 once the
  split has been stable in production._

- **T-038 … T-049** — CR-0009 (VIN identity, role upgrades, uncapped leaders, membership card,
  KYM repair), ADR-0015, branch `feat/t-041-t-049-cr-0009-remainder`.
  _Done: **T-038** KYM codes are minted by the database on profile insert and on promotion, and every
  existing leader/admin backfilled (`0021`); verification moved off the service role to a
  `SECURITY DEFINER` `verify_kym_code()` returning only public identity (`0022`).
  **T-039** `allowedTargets()` generalised to every role below the caller, matching `profiles_insert`
  and deleting the national-admin special case.
  **T-040** the ≤10 cap dropped (`0023`) with an eleven-site docs sweep.
  **T-041** permanent milestone badge on the leader dashboard.
  **T-042** [ADR-0015](../architecture/decisions/0015-voter-identity-and-role-upgrades.md).
  **T-043** `voter_ids` table + FKs + partial constraints (`0024`), `lib/vin.ts` normalisation with
  10 unit tests, VIN required at registration and provisioning; `0029` tightened the policies after
  the Supabase advisor flagged an always-true INSERT and an over-broad read.
  **T-045** member-profile scope backfilled + kept in step by a trigger (`0026`), closing the RLS
  hole where no admin could read or write any member profile.
  **T-046 / T-049** role change under the caller's own credentials, with demotion blocked while a
  leader still holds members (`0028`).
  **T-047** `members.gender` (`0025`). **T-048** server-rendered membership card behind an authorized
  route, field geometry measured off the blank artwork.
  Verified live: 12/12 leadership profiles hold codes, a leader registered 15 members, all four
  privilege-escalation refusals hold, and a member can neither read nor write `voter_ids`.
  Suites: `supabase/tests/kym_test.sql`, `supabase/tests/role_change_test.sql`, 74 unit tests._
  _Outstanding: visual sign-off (deferred by the user), and **T-044 dropped** (no VINs to backfill).
  T-048 prints a **system-assigned** ward number, not an INEC code, per the client's direction._

## 🟣 In Review
_PR open, awaiting review + CI._

- **T-024** — Cross-scope member search on the roster (branch `feat/member-search`)
  _Done: `q` searchParam, sanitized `ilike` on name + membership number within RLS scope; search
  box + clear + match count on `/app/members`. Verified live._

## ✅ Done
_Merged to `main`, meets Definition of Done._

- **T-110**: Move a voter between partitions (CR-0026 Chunk B). `public.move_member_to_partition`
  (super-admin only, `SECURITY DEFINER`) moves one rank-and-file member core↔partner or
  partner↔partner: destination-ceiling check, staff/deleted/same-partition rejection, number
  reissued in the destination partition, login re-partitioned, one `member.moved` activity row in
  the destination. `partner_id` / `membership_number` immutability yields only to a
  transaction-local `app.partition_move` flag the RPC sets and clears. Migration 0056;
  `supabase/tests/move_member_test.sql` (9 assertions) green on prod; +6 unit tests. Super-admin
  control on the voter detail page. (branch `feat/move-member-between-partitions`) _(CR-0026)_

- **T-109**: Partner administration tooling (CR-0026). The public partnership form feeds a
  `partnership_requests` table (super-admin RLS; anonymous form writes via the service role after
  validation + honeypot + per-email dedupe) and notifies the super admins; a **Requests** view
  under `/app/admin/partners` tracks the lifecycle and prefills onboarding. A partner's page gains
  **edit** (name + ceiling; widen-only, enforced in-app and by `enforce_partner_ceiling_widen_only`;
  code fixed), **add another admin**, and **reset admin password**, all reusing the shared
  `provisionPartnerAdmin` helper. Migration 0055; `supabase/tests/partner_ceiling_edit_test.sql`
  green on prod; +13 unit tests. (branch `feat/partner-admin-tooling`) _(CR-0026)_

- **T-106, T-107**: Partner-organisation final-review follow-ups. **T-106** enforces
  `partners.status`: a `BEFORE INSERT` trigger (`private.block_inactive_partner_write`) blocks any
  new member/staff row in a deactivated partition, the app shell shows the partner's staff a
  suspension screen, members keep their login, and reactivation is instant. **T-107** adds
  `public.identity_registration_status()` (SECURITY DEFINER, coarse bucket) so the registration
  actions can say "already registered under another organisation" without naming the world.
  Migrations 0053-0054; `supabase/tests/partner_status_test.sql` (11 assertions) green on prod.
  (branch `feat/partner-status-and-dup-warning`) _(CR-0026)_

- **T-094 to T-105**: Partner organisations (affiliated tenancy above the geographic hierarchy).
  A single nullable `partner_id` partition across the whole RLS scope engine, one new
  `partner_admin` role (a scoped peer of `national_admin`), the super-admin **Partners**
  onboarding surface, partner-namespaced membership numbers, community-kind nav trim, `partner_id`
  set on every registration path, and a cross-partition `movement_member_count()` for the National
  headline. Migrations 0044-0052 applied to the live project; `supabase/tests/partner_rls_test.sql`
  (20 assertions) and `supabase/tests/partner_count_integrity_test.sql` green on prod.
  ADR-0018. (branch `feat/partner-organisations`, PR pending) _(CR-0026)_
  - T-094 ADR-0018 · T-095 migration 0044 (enum) · T-096 0045 (`partners` table, `partner_id`,
    helpers, triggers) · T-097 0046 (RLS partition sweep) · T-098 0047 (membership numbers) ·
    T-099 the SQL RLS test matrix · T-100 app role maps / nav / guards · T-101 Partners surface ·
    T-102 community trim + geo-picker ceiling · T-103 `partner_id` on registration paths + 0048/0049 ·
    T-104 `movement_member_count()` + 0050 + the count-integrity test · T-105 this docs sweep
- **T-089 … T-093** — Email required at member registration + "no email on file" roster filter
  and inline add-email/provision-login for members registered before the rule; register schema
  extracted to `lib/register-form.ts` (PR #87, squash `3d061a6`) _(CR-0025)_
- **T-060** — Migration: `phone` on `profiles` + `members` + shared `lib/phone.ts` (PR `c96db0e`) _(CR-0017)_
- **T-061** — Phone field on every creation form (new-account, dev bootstrap, register) (PR `fdc75c4`) _(CR-0017)_
- **T-062** — Widened member-registration authorization to all coordinator tiers, National→Leader (PR `fdc75c4`) _(CR-0017)_
- **T-010** — Web Push (PR #24, resolves Q4) + KYM leader verification (PR #26) + wired opt-out/change-request notification events (PR #25)
- **T-023** — In-app notifications: centre + unread badge + announcements (PR #23)
- **T-021** — Admin management: deactivate/reactivate subordinate admins (PR #22)
- **T-020** — Statistics dashboard: scoped member counts + breakdown (PR #21)
- **T-057** — State activation lifecycle: a state closes when it loses its last State Coordinator
  (migration `0031`, 13 assertions in `supabase/tests/state_activation_test.sql`). Found in
  production via the national map: Ogun and Oyo sat open with no coordinator because deleting an
  account never reversed the activation. Closing is enforced in the database and one-directional;
  opening stays an intentional act. _(CR-0011 §3.2)_ · **completes** T-019's other edge
- **T-019** — State activation + inactive-state gating (PR #20)
- **T-006** — Member change-requests + leader photo upload (PR #18) · **completes** T-006
- **T-007** — Member voting view + scoped candidate management (PR #17)
- **T-009** — PWA shell: manifest + SW + offline + install prompt (ADR-0004, PR #16)
- **T-008** — Membership lifecycle / opt-out (PR #14; landed via corrective after #13)
- **T-006 (profile)** — Member profile + self passport-photo upload (PR #12)
- **T-018** — Geography import: 774 LGAs / 8.8k wards / 120k PUs (PR #11)
- **T-017** — Member login provisioning: temp password at registration + roster (PR #10)
- **T-016** — National-admin bootstrap: dev-only page + prod seed (ADR-0012, PR #9)
- **T-015** — Admin account provisioning: next-tier, in-scope (PR #8)
- **T-006a** — Member roster: scoped list at `/app/members` (PR #7)
- **T-004** — Leader registers a member + membership-number generation (PR #6)
- **T-003** — Auth: email/password sign-in + session (ADR-0011, resolves Q1) (PR #5)
- **T-001b** — Identity + membership schema + hierarchical RLS (PR #4)
- **T-002** — Supabase bootstrap: clients, env, proxy auth routing (PR #8)
- **T-001 (geography)** — schema + reference RLS + 37 states + types + import path (PR #9)
- **CR-0006 / ADR-0010** — ThinkRich umbrella rebrand to **black + green** (root + member app)
- **T-014** — Dual-brand palette (green Think-Winners via `data-brand`, ADR-0007) — later superseded by CR-0006
- **CR-0001** — client brand/org/landing capture + resolution (PR #10)
- **T-013** — Test tooling: Vitest + RTL + Playwright + CI (PR #7)
- **T-012** — Base UI primitives (PR #6)
- **T-011** — Design tokens + light/dark theming (PR #5)
- **T-000** — Engineering governance & documentation suite (PRs #2–#4)
- **Design system** — brand tokens, responsive/dashboard rules, accessibility, UI DoD (ADR-0006, PR #3)
- **Governance hardening** — pushback rule, authentic-design, learnings loop, notifications, testing (PR #4)

---

## How to use this board

1. Pull the top **Ready** task; move it to **In Progress**; create `T-<id>` branch.
2. When you open the PR, move to **In Review**.
3. On squash-merge, move to **Done** and delete the branch.
4. Keep task IDs stable; link them everywhere (branch, commits, PR).
