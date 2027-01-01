# Learnings Log

A running record of **non-obvious lessons** we've hit — bugs that fooled us, gotchas, decisions
that turned out to matter. This is the honest version of a "self-learning system": not magic, but
a disciplined habit. When something surprises you, costs you time, or you'd want a teammate (or
future-you) to know it, add a dated entry here.

> This complements — doesn't replace — the other living docs. If a lesson changes *how we work*,
> also update the relevant doc/ADR/standard. Durable, cross-session preferences also go into the
> assistant's memory. See [AGENTS.md §6](../../AGENTS.md).

## How to add an entry
Newest first. Keep it short and concrete:

```
### YYYY-MM-DD — <one-line title>
- **Context:** what we were doing.
- **Lesson:** what we learned (the non-obvious bit).
- **Action:** what we changed / the rule now (link the doc if it moved there).
```

When to log: a bug whose cause wasn't obvious; a framework gotcha; a process friction; a decision
whose rationale isn't captured elsewhere. When *not* to: things already covered by code, git
history, or an existing doc.

---

## Entries

### 2027-01-01: Chrome closes a `<dialog>` after a few presses of Esc, even when `cancel` is prevented
- **Context:** the temporary password pop-up is meant to stay until Done. It did on the first press of Esc, which is
  all the checks tried.
- **Lesson:** without a click or typing in between, Chrome stops asking and closes the dialog. Back on Android counts
  too. A password shown once was lost.
- **Action:** `components/ui/modal.tsx` stops the key itself and opens again if the browser closes it anyway. Check a
  pop-up that must stay with several presses, not one.

### 2027-01-01: clearing "the lists below" must not depend on which lists are showing
- **Context:** Give app access asks for an LGA, ward and polling unit depending on the role.
- **Lesson:** picking a place cleared only the lists the current role needed. Changing role, LGA, then role again kept
  a polling unit from the old LGA, and the server read the area from the unit alone.
- **Action:** every lower level is cleared, and the server refuses places that do not belong together.

### 2027-01-01: a link to part of a page does nothing when the route has a `loading.tsx`
- **Context:** the member home links each candidate to their seat (`/app/vote#governor`). The page opened at the top,
  both on a press and when the address was typed in.
- **Lesson:** the browser and the Next.js router look for the target while the loading screen is showing. It is not on
  the page yet, and neither looks again. Unit tests cannot see this; a real browser check found it.
- **Action:** the page scrolls to the target itself once it has mounted (`app/app/vote/scroll-to-seat.tsx`). Do the
  same for any `#` link into a route with a loading screen.

### 2026-07-17 — `z.string().uuid()` rejects hand-crafted non-v4 UUIDs (a test-data trap)
- **Context:** the admin-team deactivate action looked broken in testing — it returned 200 but made
  no change. Debug logging showed the Zod `profile_id` parse failing on `a5eed000-0000-0000-0000-…`.
- **Lesson:** our seed accounts used a memorable fake UUID prefix (`a5eed000-…`) whose version nibble
  is `0`. `z.string().uuid()` enforces RFC-4122 (version 1-5, correct variant), so it **rejects**
  those — even though Postgres stores them fine. Production ids come from `gen_random_uuid()` (valid
  v4), so real data always passes; only the seed was invalid. It *looked* like an authz/RLS bug.
- **Action:** seed test rows whose id is validated from client input with **real `gen_random_uuid()`**
  values, not a hand-crafted pattern. (`z.string().uuid()` is correct; don't loosen it.)

### 2026-07-16 — Name-keyed JSON silently merges same-named siblings; the schema decides fidelity
- **Context:** importing electoral geography from the per-state `*_polling_units.json` (an object
  keyed by LGA name → ward name → PU list).
- **Lesson:** a JSON object keyed by *name* can't represent two siblings with the same name — the
  source's dup-named wards were already collapsed into one key (Abia showed 170 ward keys vs the
  README's raw 184). This isn't a bug to "fix" by switching to the CSV: the `wards` table is
  `unique(lga_id, name)`, so the schema itself forbids two same-named wards in an LGA. The data
  model, not the file format, sets the ceiling. Polling units survived only because the JSON builder
  *merged* their lists under the shared key (PU totals matched the source exactly, 119,971).
- **Action:** import from the JSON, disambiguate same-named leaves with a `[code]` suffix (1,235
  PUs), accept the 16 merged wards, and **verify against source totals** rather than trusting the
  row-by-row count. If distinct same-named wards ever matter operationally, that's a schema change
  (add a code to the uniqueness key) via ADR — not an import tweak.

### 2026-07-16 — Gating a page by env does NOT gate its Server Actions
- **Context:** the dev-only national-admin bootstrap page (`notFound()` in production) — a page that
  mints the highest-privilege account with no auth, so it must be unreachable in prod.
- **Lesson:** `notFound()` in a Server Component only stops the *render*. The page's Server Actions
  are separate POST endpoints that can be invoked directly, regardless of whether the page rendered.
  Guarding only the page would leave the dangerous action callable in production.
- **Action:** each action re-checks `process.env.NODE_ENV` itself and refuses. Rule: **guard the
  page AND every action independently.** (Bonus: in a prod build the page prerenders as the static
  404, since `notFound()` fires at build time when `NODE_ENV=production` — verified prod = 404,
  dev = 200.) See [ADR-0012](../architecture/decisions/0012-national-admin-bootstrap.md).

### 2026-07-16 — Service-role writes bypass RLS, so re-enforce the hierarchy in app code
- **Context:** admin account provisioning needs `auth.admin.createUser` + a `profiles` insert,
  which only the **service-role** client can do — and that client bypasses RLS entirely.
- **Lesson:** the moment you reach for the service role, RLS is no longer protecting you. Any
  authorization the DB was enforcing (here: an admin may only create the *next tier down*, within
  their *own scope*) has to be re-checked in the Server Action, or an admin could forge any role at
  any scope. Two writes across two systems (Auth + Postgres) also means a partial failure leaves an
  **orphan auth user** if the profile insert fails.
- **Action:** `createAccount` re-derives the tier from `NEXT_TIER` (the same map RLS uses),
  validates the chosen geography is inside the caller's scope, and `deleteUser`s on profile-insert
  failure. The service-role client is quarantined in `lib/supabase/admin.ts` (never `NEXT_PUBLIC_`,
  runtime env guard). Rule of thumb: **service role ⇒ you own the authz check.**

### 2026-07-13 — Parallel branches silently reverted resolved doc lines
- **Context:** running several PRs at once (#8/#9/#10), all editing `roadmap.md` open-questions.
  After merging, **Q5/Q6 resolutions from #9 were gone** — reverted to the original text.
- **Lesson:** a branch cut from `main` *before* a sibling merged carries the OLD version of shared
  docs; merging it can quietly overwrite the sibling's edits to the same rows (no conflict if the
  lines "look" independent). Shared, frequently-edited docs (roadmap, board, CHANGELOG) are the
  usual victims. This is the concrete cost of the stacking I keep warning about.
- **Action:** merge dependent work **in order** off fresh `main`; keep parallel branches' edits to
  shared docs minimal; after a batch merge, spot-check the shared registers for silent reverts.

### 2026-07-12 — Next 16 allows only one dev server per project dir
- **Context:** Playwright's webServer (`next dev -p 3100`) exited with code 1; run manually it
  printed "Ready" then bailed with `⨯ Another next dev server is already running`.
- **Lesson:** Next 16 enforces a single `next dev` per project directory. A **leftover** dev
  server (from an earlier run) blocks new ones — including Playwright's webServer — even on a
  different port. Different projects (different dirs) are fine.
- **Action:** kill stray dev servers before E2E (`pkill -f "thinkrich/node_modules/.bin/next dev"`).
  When driving the app in a shell, tear the server down afterwards.

### 2026-07-12 — E2E ran against the wrong app (port 3000 collision)
- **Context:** first Playwright run failed to find even the server-rendered heading.
- **Lesson:** another project's dev server was on `localhost:3000`, and Playwright's
  `reuseExistingServer` happily ran our tests against **that** app. Shared default ports bite when
  multiple projects are open.
- **Action:** pin E2E to a **dedicated port** (`npm run dev -- -p 3100`, `baseURL` :3100). Logged
  as the rule in [testing-strategy.md](testing-strategy.md).

### 2026-07-12 — No-flash theme script causes a hydration warning on <html>
- **Context:** E2E webServer output showed a hydration attribute diff on `<html data-theme>`.
- **Lesson:** the pre-paint inline script sets `data-theme` before React hydrates, so server HTML
  (no attribute) and client DOM (attribute set) differ — React warns. Expected for this pattern.
- **Action:** add **`suppressHydrationWarning`** to the `<html>` element only (what `next-themes`
  does). The E2E surfaced a warning the SSR-DOM grep didn't — a point for driving the real app.

### 2026-07-12 — Verifying SSR HTML: count occurrences, and expect the RSC payload
- **Context:** checking the prerendered page rendered both table + card presentations.
- **Lesson:** two traps. (1) `grep -c` counts matching *lines*; minified SSR HTML is one line, so
  it returns 1 regardless of occurrences — use `grep -o … | wc -l`. (2) Next.js App Router embeds
  an **RSC flight payload** (`self.__next_f.push(...)`) inline, so visible text appears roughly
  **twice** in the HTML (once rendered, once serialized). Don't mistake that for double-rendering.
- **Action:** count with `grep -o`, and expect ~2× text occurrences in App Router SSR output.

### 2026-07-12 — Tailwind can't see interpolated class names
- **Context:** rendering brand-scale swatches with `` className={`bg-navy-${step}`} ``.
- **Lesson:** Tailwind (v3 and v4) generates utilities by scanning source for **complete**
  class strings. Interpolated/'dynamic' names like `bg-navy-${step}` are never emitted, so the
  element renders unstyled — no error, just silently wrong.
- **Action:** always write full class names (`bg-navy-700`), even if it's more verbose. For truly
  dynamic colour, use a CSS variable / inline style instead.

### 2026-07-12 — Auto-lint hook caught setState-in-effect (the guardrail earns its keep)
- **Context:** the `ThemeToggle` read `document.dataset.theme` in `useEffect` + `setState`.
- **Lesson:** React 19's `react-hooks/set-state-in-effect` flags this (cascading renders). The
  right tool for reading external/DOM state is **`useSyncExternalStore`** — it also fixes SSR
  hydration for theme (server snapshot vs client snapshot). The PostToolUse lint hook blocked the
  commit-worthy mistake at write time — exactly its purpose.
- **Action:** read external/DOM/browser state via `useSyncExternalStore`, not effect+setState.

### 2026-07-12 — Hook heredoc swallowed piped stdin
- **Context:** building the `block-main-commit.sh` PreToolUse hook; a smoke test appeared to pass.
- **Lesson:** `python3 - <<'PY'` makes the heredoc the program *via stdin*, so the piped hook
  payload (`printf … | …`) never reaches the program — `sys.stdin` was the script text, not the
  JSON. The test "passed" only because the no-match path also exits 0. A green test can be green
  for the wrong reason.
- **Action:** pass the program with `python3 -c '…'` and pipe the payload to stdin; verify the
  *side effect* (blocks on `main`, allows on a branch), not just the exit code. Reinforced our
  testing habit: assert behaviour, not just "it ran."

### 2026-07-12 — `git rev-parse --abbrev-ref HEAD` is empty on an unborn branch
- **Context:** the same hook checked the current branch; it failed to block in a fresh test repo.
- **Lesson:** on a branch with no commits yet, `git rev-parse --abbrev-ref HEAD` errors/returns
  empty. `git branch --show-current` returns the name (e.g. `main`) even with no commits.
- **Action:** use `git branch --show-current` for "what branch am I on" checks.

### 2026-07-12 — Gold fails as text on white (brand contrast trap)
- **Context:** building the colour system from the logo (navy + gold).
- **Lesson:** the brand gold `#C9A227` is only ~2.4:1 on white — **fails WCAG AA for text** — but
  ~7.1:1 with dark text on a gold fill. Beautiful brand colours can be accessibility traps.
- **Action:** codified the rule in [brand-and-color.md](../design/brand-and-color.md): gold is a
  fill with dark text (or `gold-700+` for gold-coloured text), never body text on white.

### 2026-07-12 — New `.claude/settings.json` needs a reload to activate
- **Context:** wiring guardrail hooks + permissions mid-session.
- **Lesson:** the settings watcher only picks up `.claude/settings.json` if it existed when the
  session started; creating it mid-session means hooks don't fire until `/hooks` is opened or the
  session restarts.
- **Action:** after adding hooks, tell the user to open `/hooks` once (or restart); don't assume
  the hook is live in the same session.

### 2026-07-12 — PR sequencing when config depends on docs
- **Context:** the Claude Code config (AGENTS.md links, `@docs/...` command refs) depends on the
  governance docs existing.
- **Lesson:** a PR that references files living in another unmerged PR has dangling links until
  both merge. Foundational, dependency-ordered work is cleaner merged in order than stacked.
- **Action:** merge the depended-on PR first, then branch the dependent work off updated `main`.

### 2026-07-29 — A passed-in `absolute` loses to a component's own `relative`
- **Context:** CR-0010's leadership section. The President's second portrait had to overlap the
  primary's corner, so `absolute right-0 bottom-0` was passed to `<Portrait>` via `className`.
  It rendered *below* the primary instead, in normal flow.
- **Lesson:** `Portrait` sets `relative` on its own root and appends the incoming `className`.
  Both utilities have identical specificity, so the winner is whichever Tailwind emits **later in
  the generated stylesheet**, not whichever appears later in the class attribute. `relative` won.
  Class-attribute order is not a cascade.
- **Action:** never override a component's own positioning by passing a competing utility. Wrap it
  in a positioned parent instead, or have the component accept an explicit prop. The same trap
  applies to any single-property pair a component sets internally (`block`/`flex`, `static`/`fixed`).

### 2026-07-29 — Verify client assets before designing around their count
- **Context:** the leadership section was designed on the client's statement that "the president and
  vice president have two images." The supporting band was built as a 2+1+1 grid so the Vice
  President's double-width cell could hold both of theirs. When the files arrived, one of the two
  was a full-length shot across a hall: head ~170px inside 851x1280, so a head-and-shoulders crop
  lands near 350px and is too soft for any tile. Effectively one usable image, and the band had to
  be rebuilt as equal thirds.
- **Lesson:** an asset count is not an asset. "We have two images" says nothing about register,
  resolution, or framing, and a layout whose structure *depends* on the count is a layout built on
  an unverified premise. Real photos also broke the hierarchy a second way: the President's
  side-by-side pair computed to ~263px against ~347px tiles below, so the lead was smaller than the
  supporting cast — invisible while placeholders stood in.
- **Action:** for asset-dependent layouts, inspect the actual files (dimensions and subject framing)
  before committing to a structure, and sanity-check computed element widths against the hierarchy
  you intend. Placeholders hide both problems. Where assets are still outstanding, prefer a
  structure that degrades to fewer items rather than one that requires a specific count.

### 2026-07-30 — An invariant enforced on one edge is not enforced
- **Context:** the national map showed Ogun and Oyo as active states with no State Coordinator and
  nobody registered. The rule, written into the schema since 0001 and printed on the states page, is
  "active once a State Admin is assigned". Creating a coordinator set `states.is_active = true`
  (`new-account/actions.ts`). Deleting that coordinator deleted the auth user and nothing else, so
  the flag stayed true. Both states sat open for member registration, which `is_active` gates, with
  nobody supervising them. No activity log entry existed either way, so the state of the data could
  not be explained from the audit trail.
- **Lesson:** a rule phrased as "X once Y" quietly describes a transition, not an invariant, and it
  is natural to implement only the direction the sentence mentions. The forgotten direction is
  usually the unsafe one, because the safe direction is the one someone deliberately performs. Two
  aggravating factors: the write lived in a server action, so every *other* path to the same state
  change (cascade delete, deactivation, role change, geographic move) bypassed it; and a flag that
  changes with nothing logged leaves nobody able to reconstruct why.
- **Action:** when writing "A once B", state the contrapositive out loud and decide explicitly
  whether it holds. If it does, enforce the closing direction in the database, where no code path can
  forget it, and keep the opening direction in app code where it is an intentional act. Log both.
  Prefer one-directional automation: closing on its own is safe, opening on its own overrules a human
  decision. Check that a UI encoding of a status is not the only thing that would ever reveal a stale
  flag; here the map was correct and the data was wrong.

### 2026-08-06 — A `"use server"` module may only export async functions (tsc won't tell you)
- **Context:** the `completeMyMembership` action file (CR-0014) also exported a synchronous helper,
  `isAdult`. `tsc --noEmit` passed and the unit test passed, but every route importing that module
  rendered blank in the browser: Next fails the module at build/runtime with "Server Actions must be
  async functions." It only surfaced when the running app was screenshotted for sign-off.
- **Lesson:** in a file with the `"use server"` directive, *every* export must be an async function
  (they are all treated as server actions). A sync helper alongside your action compiles fine and
  type-checks fine, then breaks the whole route at render. Type-checking and unit tests do not cover
  this class of error, because it is a framework contract, not a type error.
- **Action:** keep pure/sync helpers out of `"use server"` files (put them in a plain `lib/*`
  module and import them). Always exercise a new server-action surface in the *running* app, not just
  tsc + unit tests, before claiming it works. Two related process notes from the same session: an
  end-to-end Playwright check that used `button[type="submit"]` clicked the sidebar's Sign-out button
  instead of the form button (target buttons by accessible name); and verifying the flow against the
  real database is what caught a second bug where the action overwrote an existing profile VIN
  instead of reusing it. Prefer real-app verification for auth/session/action changes.


### 2026-08-07 - A new enum value cannot be added and used in the same transaction
- **Context:** CR-0015 adds a `super_admin` value to the `user_role` enum, then references it in
  `role_rank`, several RLS policies, and a CHECK. Doing all of that in one migration fails: Postgres
  forbids using a newly-added enum value in the same transaction that added it (the value is not
  committed yet), and `apply_migration` runs each migration in a transaction.
- **Lesson:** split it. Migration A does only `ALTER TYPE ... ADD VALUE` (a separate transaction);
  migration B, applied after A commits, references the value. An unused added enum value is harmless,
  so A is safe to ship on its own. Adding the value with `BEFORE 'national_admin'` keeps the enum's
  sort order aligned with `role_rank`, though `role_rank` (a CASE function) is the real ordering
  source, not the enum sort.
- **Action:** for additive role/enum work, use two migrations. Prefer `ALTER POLICY ... USING/WITH
  CHECK` and `CREATE OR REPLACE FUNCTION` to extend existing objects in place (no drops, so RLS is
  never briefly absent); a CHECK constraint is the exception (drop + re-add). Dry-run the second
  migration with BEGIN/ROLLBACK on prod first, and prove the new grants with an allow/deny RLS test
  that impersonates each role (a super_admin creating a national, and a national being denied a
  super_admin, both run under the impersonated JWT so RLS is actually exercised).


### 2026-09-07 - A trigger function shared by two tables must guard table-specific columns with a nested IF
- **Context:** `private.enforce_partner_ceiling()` (CR-0026) backs `BEFORE` triggers on both
  `profiles` and `members`. `profiles` has a `role` column; `members` does not. The obvious
  `IF tg_table_name = 'profiles' AND NEW.role = 'partner_admin' THEN` raises
  `record "new" has no field "role"` on every `members` write, because PL/pgSQL resolves field
  references against the record's type when it *plans* the whole boolean expression, before SQL's
  runtime `AND` short-circuit ever runs.
- **Lesson:** short-circuit evaluation does not save you here. The condition that touches a
  table-specific column has to be in its own nested `IF`, reached only after the
  `tg_table_name` check has already passed as a separate statement:
  `IF tg_table_name = 'profiles' THEN IF NEW.role IN (...) THEN RETURN NEW; END IF; END IF;`.
- **Action:** when one trigger function serves triggers on more than one table, every reference to
  a column that is not on all of those tables goes inside a `tg_table_name`-gated nested `IF`, never
  a flat `AND`. A `BEGIN/ROLLBACK` dry-run that only re-creates the function will not catch this;
  the dry-run must actually fire the trigger on each table (insert a row of each shape).

### 2026-09-07 - SECURITY DEFINER is the clean way to expose one cross-partition aggregate
- **Context:** CR-0026 walls partner members off from the core geographic admins by adding
  `partner_id is not distinct from private.current_partner_id()` to every scope predicate. But the
  National dashboard's headline movement total must still count partner members (CR-0026 §1).
- **Lesson:** don't weaken the row predicate for the total's sake, and don't build a definer RPC
  that returns rows (that just relocates the leak). A `SECURITY DEFINER` function returning a single
  scalar (`public.movement_member_count()`) gives the one number that must cross the wall while every
  row-returning path stays fully partitioned. Keep its body a faithful mirror of whatever the app
  already computed for that number, and prove equality on the all-core database before shipping
  (here: 286 == 286).
- **Action:** for "this one aggregate is public/global but the rows behind it are not", reach for a
  scalar `SECURITY DEFINER` function with `set search_path = ''` and schema-qualified refs, granted
  to the roles that need it. Test both halves: the aggregate crosses the partition (assert under an
  impersonated in-partition-excluded session) and the row drill-down does not.

### 2026-12-16 - An error is not a role: a failed profile read showed a super admin the member home
- **Context:** Right after signing in, a super admin intermittently saw the member dashboard, or
  "Your role cannot create accounts" on new-account; a hard refresh fixed it. The sidebar (layout)
  identified them correctly in the same render.
- **Lesson:** The profiles SELECT policy always lets a user read their own row, so an empty result
  for a signed-in user is impossible: the query errored. Every page ran its own `getUser()` +
  profiles read and destructured only `data`, so the error was dropped and `profile?.role ??
  "member"` picked a role. With the read repeated in the layout and the page, one could fail while
  the other succeeded. The underlying error code was never logged, so it could not be diagnosed
  from production. Also: Next 16's error-boundary `reset` does not re-fetch; `unstable_retry`
  does.
- **Action:** `lib/auth/caller.ts` (`getCaller()`): one cached lookup per request, up to 3 attempts, log
  the code, return `status: "error"` instead of a role. Pages throw `CallerLookupError` into the
  boundary. Rule: never default a role from a failed read; check `error`, not just `data`.
- **Root cause (confirmed from Supabase edge logs):** PostgREST answers `401` with
  `proxy_status: PostgREST; error=PGRST303` (JWT time-claim validation) for tokens 1-2 s old, i.e.
  right after sign-in or refresh. 9 in the 24 h to 2026-12-16 09:00Z, all on the first
  `profiles` read. The same token is accepted moments later, so `getCaller()` retries 3 times
  with 0.5 s / 1 s waits. Worth raising with Supabase support (clock skew between Auth and
  PostgREST); if they fix it upstream the retry becomes a harmless no-op.

### 2026-12-16 - RLS helpers ran once per row; two SQL suites had silently stopped running
- **Context:** The home page's three counts took 300 to 900 ms each on tables of about 1,000 rows
  and were about 80% of all authenticated database time. `profiles` showed 22.6 million index
  scans for 1,140 rows.
- **Lesson 1:** a policy like `using (private.member_in_scope(cols...))` runs the function per row,
  and every `private.current_*()` call inside it is a SECURITY DEFINER lookup on `profiles`, so it
  also runs per row. Wrapping those calls in `(select ...)` inside the function does NOT help: a
  SQL function is only inlined into the query when its body has no subqueries and no `SET`
  clause, so nothing gets hoisted (measured: no change). What works is reading the caller once in
  the POLICY, as an uncorrelated `(select private.caller_ctx())`, which Postgres runs once per
  statement as an InitPlan, and passing it to a pure comparison function. 228 ms became 16 ms.
- **Lesson 2:** `rls_test.sql` and `elective_offices_rls_test.sql` had failed on their seed data
  since 0024 added `profiles_vin_required` / `members_vin_required`, so none of their assertions
  had run since then. Two expectations had gone stale meanwhile (CR-0017 item 7 lets
  coordinators register members). A suite that dies in setup looks the same as a red assertion
  only if someone runs it; nothing did.
- **Action:** 0058 adds `private.caller_ctx()` plus `member_visible` / `profile_visible`, and the
  7 scope policies pass the caller in once. Before applying an RLS change, run every suite in
  `supabase/tests/` with and without the migration in a rolled-back transaction, and compare
  per-user visible counts on real data inside ONE repeatable-read snapshot (live writes between
  two separate runs make the comparison meaningless). Running the suites in CI is still open.

### 2026-12-16 - A new CHECK constraint broke seven SQL suites, again unnoticed
- **Context:** 0060 added `profiles_status_allowed` (`active`, `inactive`). Production had no other
  values, so it applied cleanly. Seven suites in `supabase/tests/` seeded staff as `frozen` (to
  sidestep the VIN rule), so every one of them died in setup from then on.
- **Lesson:** the same failure as the one above: a constraint that is right for production can
  still be wrong for the fixtures, and nothing runs the fixtures. Dry-running the migration on
  production data alone does not catch it.
- **Action:** any migration that adds or tightens a constraint runs ALL suites with the migration
  in a rolled-back transaction before it is applied, not only the suites that look related.
  Running the suites in CI is still the real fix.

### 2026-12-18 - A flat width-per-character estimate let capitals run off the membership card
- **Context:** CR-0027 swaps the card's WARD number for the ward's name. Rendering the longest real
  names showed "OSSAH/PALM/OGUTA/JOS - URBAN II PRIMARY UMUAHIA NORTH" overflowing the card edge.
- **Lesson:** `fitText` estimated width as 0.5 x font size per character, calibrated on one mixed-case
  name. Bold capitals are about 0.7, so text in capitals was judged to fit when it did not. The
  same estimate guarded the NAME line, so a member name typed in capitals had the same exposure.
  A unit test built on the estimate cannot catch this: it checks the estimate against itself.
- **Action:** `sansEm` measures per character from the Helvetica Bold widths (Arial is
  metric-compatible), plus a 7% margin. It was checked by measuring all 8,797 ward names and 774
  LGA names in Chrome: none renders wider than estimated (worst 0.998). Text-fit changes to the
  card are verified against a real browser render, not only against the estimate.

### 2026-12-19 - Builds that download fonts fail at random
- **Context:** CI failed on code that had just passed, with "Can't resolve
  '@vercel/turbopack-next/internal/font/google/font'". `next/font/google` fetches from Google during
  every build, and one dropped request fails the whole build.
- **Lesson:** that error is the network, not the code. Re-running hides it until next time. When
  bringing fonts in, the `latin` file alone is not enough here: ẹ, ọ, ị and ụ are in Google's
  `vietnamese` file. Check claims like this in a browser (CDP `CSS.getPlatformFontsForNode`): the
  `latin-ext` range lists ṣ and ₦, but these typefaces have no glyph for either.
- **Action:** all fonts are in `app/fonts/` and load with `next/font/local`.

### 2027-01-01 - Chrome spends the first Escape on clearing a search box
- **Context:** the phone's full-screen person search is a native `<dialog>`, which normally closes on Escape.
- **Lesson:** inside `<input type="search">` the first Escape clears the text and the dialog stays open. Unit
  tests do not show this, because jsdom has neither behaviour.
- **Action:** handle Escape on the dialog itself, and check keyboard behaviour in a real browser.

### 2027-01-01 - A helper that does nothing outside its provider hides a missing provider
- **Context:** `useToast` is a no-op without `<ToastProvider>`. The provider was written in T-025 and never mounted, so
  no toast ever appeared, and every unit test passed because tests add their own provider.
- **Action:** mounted in `app/app/layout.tsx`. For anything that depends on a provider, check once in the running app.

### 2027-01-01 - A dialog's "close" event arrives late, and React mounts twice in development
- **Context:** every pop-up passed its unit tests and none stayed open in the browser.
- **Lesson:** in development React mounts, unmounts and mounts again. Closing a `<dialog>` queues its `close` event, so
  the event from the first mount reached the second one's listener and shut it.
- **Action:** `modal.tsx` ignores `close` while the dialog is open. The test stub now sends the event late too, and
  there is a Strict Mode test. New pop-ups use `components/ui/modal.tsx`, never their own overlay.

### 2027-01-01 - React resets a list even when its value is held in state
- **Context:** after a refused correction the "What is wrong?" list showed "Full name" while the form held "Date of birth".
- **Lesson:** React 19 resets a `<form action>` when the action settles. Text boxes held in state survive, because React
  keeps their default in step. A `<select>` does not: it goes back to its first option and would submit that.
- **Action:** `components/ui/select.tsx` marks the chosen option as the default. A bare `<select value>` inside a
  form action still has the problem, so use the shared one.
