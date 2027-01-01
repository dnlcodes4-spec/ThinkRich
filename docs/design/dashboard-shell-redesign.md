# Dashboard Shell Redesign, Working Notes

Status (2027-01-01): every screen is approved. The shell and sign-in page are built and approved by Daniel (CR-0034, ADR-0022); the shared parts and pop-ups are built and approved (T-143), with the list of form mistakes just above the submit button instead of at the top; inner pages keep their old layout until their wave. This file is the resume point.

## Design artifact (single source for this redesign)

All design work happens in one Claude Design artifact, "ThinkRich dashboard redesign"
(private to Daniel, so not linked here). Add new pages to it; do not create another. Its
Moodboard page holds the Mobbin references, grouped by shell question. References not picked are on
its "Set aside" page.

Reference picks (2027-01-01), which take priority over the five directions below:

- Getting around: Bonsai, without its Cmd+K search.
- Finding a person: Pipedrive.
- Reading a list of records: Vanta.
- Showing the numbers: Profound (map beside a ranked list, change next to each count).

Status (2027-01-01): shell and modal designs are done. Leader and member views are on the artifact's
"Leader" and "Member" pages, approved by Daniel. Design is approved in the artifact before any app code is written.

Navy scale (2027-01-01): rebuilt around the brand navy, now applied to the shell mockups. The app's
tokens are not changed yet; renumbering touches about 14 files and must be one change after sign-off.

| Step | Value | Use |
|------|-------|-----|
| 50 | `#f0f6fd` | Selected rows, quiet panels |
| 100 | `#dfebfb` | Active menu item |
| 200 to 500 | `#c3daf7` `#9bc1f1` `#6da1e3` `#4680c9` | Map and chart shades |
| 600, 700 | `#2d65aa` `#1e4f89` | Small text, icons, chart lines, focus ring (600) |
| 800 | `#133b6b` | Button and link hover |
| 900 | `#0a2a4e` | Brand navy (was 700): buttons, links, member card |
| 950 | `#021435` | Dark panels |

The map uses 300, 400, 500, 700, 900. Borders stay neutral grey, not navy.

Type scale (2027-01-01): major second (1.125) from 16px, rounded: 13, 14, 16, 18, 20, 23, 26, 29, 32,
36, 41. Weights are 400, 500 and 600. 13px is the smallest text. This replaces the ~1.25 scale in
[typography.md](typography.md), which gets updated with the code after sign-off. Spacing keeps the 4px
steps in [layout-and-spacing.md](layout-and-spacing.md): 4, 8, 12, 16, 24, 32.

Typeface (2027-01-01): Inter for everything in the dashboard, including titles, the brand name and
membership numbers (with `tabular-nums`). Reason from Daniel: serif fonts are not clear enough to read.
This goes against [ADR-0009](../architecture/decisions/0009-type-system.md), which turned Inter down, so
a new ADR is needed before the code changes. Dashboard and login page (Daniel, 2027-01-01): the other
public pages keep their current fonts.

Buttons (2027-01-01): one outlined style, after Bonsai, replaces underlined links. White, 1px `#cbd5e1`
border, 8px corners, weight 500. 32px tall inside panels, 40px elsewhere on a computer, 48px on a phone.
Solid navy is kept for the main action.

Gold (approved by Daniel, 2027-01-01): the interface uses navy shades only. Gold stays in the
logo and the number on the member card. Green, orange and grey stay for status labels.

Modals (style approved by Daniel, 2027-01-01): on the artifact's "Modals" page. One style for every
pop-up, after Linear (risky actions), Klaviyo (short forms) and Chime (phones). Centred on a computer, a
panel from the bottom on a phone. Navy button for actions that can be put right; red button plus typing
the name for permanent ones. Today the app asks in three ways: real pop-ups (`vin-prompt`,
`change-password-prompt`, `complete-membership-prompt`), `<ConfirmSubmit>` inside the row, and forms that
open in place (erase, delete account, bulk message). The build must trap focus, close on Esc and return
focus, per [accessibility.md](accessibility.md).

Leader and member views (approved by Daniel, 2027-01-01):

- Leader: side menu with Home, My voters, Verify a leader, Overview; Register a voter is the navy header
  button. Five tabs on a phone. No person search in the header, because a leader sees only their own voters.
- Ten voters is a first goal, not a limit (CR-0009, migration 0023). `app/app/stats/page.tsx` still says
  "max 10 per leader" and [ux-by-user-type.md](ux-by-user-type.md) still asks for a block at the cap; both
  are out of date. Decided by Daniel, 2027-01-01: paused voters count everywhere, and a leader's
  own membership does not (CR-0035). My voters still lists it, so that list can show one more than the home.
- Member: a bar across the top on a computer instead of a side menu, because there are three places to go.
  Cost: a second layout to build and keep.
- Member home lists the candidates backed where they live. Today it only links to them.
- The candidate card loses its gold edge and badge; backed candidates get a navy border and label.

Components (approved by Daniel, 2027-01-01): on the artifact's "Components" page. Buttons and
their states, form parts, a form with mistakes, empty/loading/error/offline, messages, menus, labels, icons,
long names, small laptop and tablet. Decisions the build must carry:

- Input border is `#64748b` (4.8:1 on white). The earlier `#94a3b8` was 2.6:1, below the 3:1 rule.
- Switched-off buttons: `#f1f5f9` fill, `#e2e8f0` border, `#64748b` text. Pressed: navy 950, or navy 100 when outlined.
- Status words, one set: Active, Paused, Removed, Waiting, Applied, Declined. `status-pill.tsx` says Pending and
  Approved, `profile/page.tsx` says Waiting for review and Applied; both change. Waiting is navy, not orange, so
  it is not mistaken for Paused.
- Date of birth is three boxes (day, month, year), not a calendar. Calendars stay for recent dates, like the log.
- Short messages: 4 seconds, 7 for a failure, three at most. On a phone they sit above the tabs.
- Long names wrap and are never cut. Totals are written in full.
- From 1024 to 1279 wide: 240px side menu, membership number under the name, Registered column dropped.
  Below 1024: bottom tabs, and everything tappable is at least 44px.
- Offline page: redesigned after Daniel asked for it to be centred and more premium (2027-01-01).
  Centred, one large fading signal graphic in navy shades, a 29px title. No bell, account button or
  tabs, because they lead nowhere offline. Try again checks the connection and says if it is still down.
  Built in `public/offline.html`; change the cache name in `public/sw.js` whenever that file changes.

Coordinator screens (approved by Daniel, 2027-01-01): on the artifact's "Coordinator" page, shown
as a State Coordinator. Correction requests, Team, Statistics and the phone More menu.

- Correction requests: list on the left, the chosen request on the right, with the current value beside the one
  asked for. Opens on Waiting; today it opens on everything. LGA, Ward and Unit Coordinators can look but not
  decide, as in `review_change_request` (0062).
- Today a refused approval (email already used, under 18) shows nothing: `reviewChangeRequest` only logs it. The
  build must return the reason and show it.
- Team: "Inactive" becomes Paused, and "Deactivate" becomes Pause account, to match the one set of status words.
- Changing a role to a lower level fails today when the person has no ward or polling unit on record, which is
  always so for an LGA Coordinator. The pop-up asks for the missing area; `changeRole` must accept it.
- Statistics: weekly bars replace the rising line, as on the leader's Overview. "New in 30 days" for each LGA is
  new: `stats_overview()` returns only a name and a count, so it needs a migration.

Remaining screens (approved by Daniel, 2027-01-01): every other dashboard screen is now in the artifact, 70
boards (31 computer, 39 phone). "Coordinator" page, lower half: Home, voters, one voter, app access, add ward, add
polling unit, candidates, register, verify. "Sign-in and account" page: login, notifications, account, membership
card, paused membership, failed and not-found pages, the three required pop-ups. "National and partners" page:
states, geography, partners, partnership requests, people, activity, data health, seat areas, move, partner home.
Dark mode is left out on purpose.

Decided by Daniel with "yes to all" (2027-01-01): Paused replaces Inactive, and each LGA shows new people in 30 days.
Read from the same answer, and told to him so he can correct it: the full-page failed and not-found screens match
the offline one.

New compared with the app today, so each needs work beyond restyling:

- Coordinator Home: newest voters, and new people by LGA (same migration as the 30-day count above).
- Give app access: role, area and details on one page instead of three steps.
- Filters for office and status on candidates; search and filter on States; Activity grouped by day and filtered
  by subject; a 30-day count on the partner's Home.
- Seeing the membership card before downloading it, and who to ask about a forgotten password.
- New words: states are Open or Closed (not Active or Inactive), "Can register in" (not Ceiling), "Campaign partner"
  (not Political), and a partnership request is Added (not Onboarded).
- Partnership requests: Mark as contacted and Decline buttons instead of a status dropdown.

Home pages as built (approved by Daniel, 2027-01-01). Where they differ from the boards, and why:

- "New in 30 days" for each LGA and state is missing until T-145 adds it to the database. The total for the whole
  area is there. The national table shows leaders in that column for now.
- The National Coordinator gets no 30-day total: the headline includes partner organisations, which the database
  hides from that count.
- "Download card", not "View card", because the card downloads today. It changes with the card screen in T-146.
- The partner home also shows the partner's own membership and how many members have no email (CR-0014).
- A count that cannot be read says so. It is never shown as 0. Smaller figures share one line, "Some figures
  could not be loaded".
- "No email" leaves out staff whose membership has no email but who already sign in. A partner's headline counts its
  members only, so a new partner starts at 0 rather than at its own account.

Voters list and voter page as built (approved by the owner, 2027-01-01). Where they differ from the boards, and why:

- A paused voter shows their real login, not "Cannot sign in": they can sign in, and that is how they start again.
- 50 rows a page, not 10. "Clear filters" also sits in the row, and "Export CSV" is under the list on a phone.
- The voter page has an "App login" line and, when paused, a box with Reactivate and Delete. A phone's list has no
  buttons, so these had to live somewhere.
- Correction requests on the voter page have Apply and Decline, the same as the requests screen.
- "Download card", not "View card", as on the homes.
- Filters, page controls and the row menu are shared parts (`components/ui/list-filters.tsx`, `list-pager.tsx`,
  `use-popover.ts`) for the requests, team and activity lists. Activity still uses the old bar.

Correction requests as built (approved by the owner, 2027-01-01). Where it differs from the boards, and why:

- "View voter" is on the phone too, beside the name.
- After a decision the next request opens by itself. On a phone you go back to the list.
- Someone with no app login gets no notification, so the line says to tell them yourself.
- A partner organisation's staff wait for "your Partner Admin", not a State Coordinator.

Team as built (approved by the owner, 2027-01-01). Where it differs from the boards, and why:

- Becoming a Member asks for no ward or polling unit: the area comes from the person's own membership. Member is
  offered only to an active person whom someone else registered. Others would be locked out, or could never be deleted.
- Pausing, deleting or moving a State Coordinator says that a state left without one closes for registration. The
  database already did this (0031); nothing said so.
- Staff who filled in their own membership are registered under themselves. When that is all that stops a role
  change, the message says so.
- Deleting someone who still has voters opens a warning first, which asks who gets them (CR-0035). Nobody is chosen
  for you, because nothing can move them back. The name to type comes after it. A role change still waits for T-148.
- When some of the voters live outside the area of the person deleting, only that person can take them (0072). The
  pop-up says so.
- The voter page's "Change role" is the same pop-up, so it asks for a missing area too.
- Partner Admins are listed by partner. Their role, and a Super Admin's, cannot be changed here.

Give app access as built (approved by the owner, 2027-01-01). Where it differs from the board, and why:

- "Not listed? Add a ward" and the same for a polling unit sit under their lists and open a pop-up. The board left
  them out, but CR-0018 needs them.
- Done opens Team on the new person's role, so they can be seen there. Create another keeps the role and area.
- Someone whose own area is the only one possible is not asked for it: the page names it under the role.
- Partner Admin is not offered. They need an organisation, and the database refused every one made here. Partners
  creates them.
- Super and Partner Admins can use Add polling unit. Their menu showed it and the database allows it (0069), but the
  page said their role could not.

What each role gets: only State and LGA Coordinators see Add ward; Unit Coordinators have no candidates; the
National Coordinator has no Partners, People or Move; a community partner has Home, Register, Members and Statistics;
a campaign partner has the coordinator screens plus Activity.

Found while drawing, not changed:

- `logo-mark-light.png` has a white T and M, which vanish on white. Light screens, in the app and in the mockups,
  show only the gold W. Fixed in the app: `logo-mark-navy.png`, cut from `logo-full.png`, is used on white.
- Paused memberships are deleted after 30 days. The client has not confirmed that period; Daniel will ask. Deletion stays as it is until they answer.

## Goal and approach

The dashboards need a redesign focused on clarity, ease of use, and consistency across every
screen size. The agreed approach is foundation-first, not a screen-by-screen repaint:

1. Fix the shell first (navigation, header, how a list of records reads).
2. Tighten token and component usage so screens stop drifting.
3. Restyle screens in waves, highest-traffic first (home variants, then the big data lists).

Reasoning: the core complaints are inconsistency, hard to get around, and weak UI/UX. Those are
shell and information-architecture problems, so the shell is the first deliverable.

## What exists today (do not rebuild from scratch)

There is already a usable design system. It is applied inconsistently, which is the real problem.

- Tokens: `app/globals.css` (semantic colors, navy/ink/gold/green scales, type vars, `--radius-card`,
  brand scoping via `[data-brand="think-winners"]`).
- App shell: `app/app/layout.tsx` wraps all `/app/*` routes.
- Navigation: `components/app-shell/sidebar.tsx`, `app-header.tsx`, `bottom-nav.tsx`, and the
  role logic in `components/app-shell/nav.ts` (`navForRole()`).
- UI library: `components/ui/*` (button, input, card, `data-table`, `record-card`, `status-pill`,
  badge, toast, empty-state, skeleton).
- Lists/admin: `components/admin/admin-filter-bar.tsx`, `pager.tsx`.
- Stats: `components/stats/charts.tsx`.
- Brand override: `app/think-winners/layout.tsx` (Fraunces display, navy + gold).
- Scope if "all dashboards": about 34 pages across member, leader, coordinator, partner admin,
  and super admin roles. Roughly 20 to 25 unique UI patterns.

Responsive patterns already in place: sidebar on desktop, sticky bottom-nav (5 tabs + More) on
mobile, and a documented table-to-card pattern (`data-table` + `record-card`). No dark mode
currently (removed by request, may return).

## The five shell directions

A visual moodboard exists. Open `test-results/moodboard/index.html` in a browser. Each direction
is rendered as a working shell mock (sidebar, header, KPIs, a members table) using real
Think-Winners content, with the real product references shown under it. Static renders are in
`test-results/moodboard/shots/` (`s1`..`s5`.png, `overview.png`). Reference screenshots are in
`test-results/moodboard/refs/`.

| # | Name | Character | Palette (core hexes) | Type | Best for |
|---|------|-----------|----------------------|------|----------|
| 01 | Civic Ledger | Institutional, light, authoritative. Hairline rules, not cards. | navy `#0a2a4e`, gold `#8a6d1c`, paper `#fbfaf7`, sand `#f4f1e9`, ink `#1c2533` | Fraunces / Hanken Grotesk / JetBrains Mono | Trust, verification, membership numbers |
| 02 | Groundswell | Warm, momentum-forward, rounded, big numbers. | green `#0a7c43`, mint `#cdead8`, `#f6f8f5`, ink `#15251b`, white | Hanken Grotesk (one family) / JetBrains Mono | Mobilising field leaders, mobile-first |
| 03 | Operations Console | Dense, dark, search-first power tool. | indigo `#4f7cff`, cyan `#58c6d6`, `#0f1420`, `#141a26`, `#e7ebf3` | Space Grotesk / JetBrains Mono | Admins and coordinators in thousands of records |
| 04 | Clear Desk | Calm, white, neutral, low cognitive load. | blue `#1f4fd8`, `#e4e9f7`, white, `#f5f6f8`, ink `#1a1f29` | Hanken Grotesk / JetBrains Mono | Widest audience, lowest risk, least personality |
| 05 | The Gazette | Editorial, serif masthead, gold rules, ruled rows. | forest `#11261c`, gold `#9a7816`, `#fcfaf4`, `#f7f2e6`, ink `#23201a` | Newsreader / Libre Franklin / JetBrains Mono | A strong, ownable institutional identity |

### References per direction (Mobbin)

- 01 Civic Ledger: Vanta (trust-first register), Salesforce (calm record density).
- 02 Groundswell: Meetup (member management), Mailchimp (approachable audience).
- 03 Operations Console: Attio, Pipedrive (dense tables), Mixpanel, Lightfield (calm dark lists).
- 04 Clear Desk: Dub, Plausible, Framer, Seline (airy, light dashboards).
- 05 The Gazette: Semrush (ruled report density) plus print/gazette cues.

## Recommendation

Start with **01 Civic Ledger**, grafting the **search-first top bar from 03 Operations Console**.

- Consistency: one token set, and it reuses the navy/gold already in the repo, so less rebuild and
  less drift.
- Hard to get around: a search-first header lets people jump to a member, ward, or ID instead of
  hunting through nav.
- UI/UX: serif headings plus hairline hierarchy give clarity without stacked-card noise.

Counter-case: Clear Desk is safe but risks generic; The Gazette is the most memorable but the most
expensive and easiest to get wrong; a fully dark Operations Console is great for admins but may
feel heavy for ordinary members, so keep dark as an admin-only mode later, not the default shell.

## Next step (open decision)

1. Pick a direction (or a blend).
2. Write the shell design doc: navigation and information architecture, the token set, and the
   shared components it standardizes. Follow the repo design method.
3. Get visual sign-off, then build the shell. Screens follow in waves.

## Non-negotiables to honour during the build

- Use semantic tokens, never raw hex or px, in product code (`app/globals.css`).
- Mobile-first: sidebar collapses to bottom-nav, tables become card lists.
- WCAG AA contrast (mind gold on white).
- Respect the brand split: navy + gold for Think-Winners, ink + green for the umbrella.
- Client-driven changes go through the Change Request process (`/cr`) before code.
- Get visual sign-off before committing any UI.
- House style: no em dashes, no uppercase kicker labels above headings.
