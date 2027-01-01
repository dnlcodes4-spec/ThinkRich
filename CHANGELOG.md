# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Entries are derived from [Conventional Commits](https://www.conventionalcommits.org/).

## [Unreleased]

### Added
- **Give app access is one page** (CR-0034). Role, area and the person's details are filled in together, instead of
  three steps that each reloaded the page. Everything wrong is said at once, and nothing typed is lost. A missing
  ward or polling unit can still be added there. The password opens in a pop-up that stays until Done.
- **An account that still has voters can be deleted** (CR-0035). A warning says how many voters they have and asks
  who looks after them next. Then comes the name to type, as before. The voters are never deleted, and the person who
  gets them is told. Needs migration 0072.
- **New Team screen** (CR-0034). Each role is a button with how many people hold it, and the list shows each
  person's area. Pause, reactivate and delete sit behind a "..." button; on a phone they open from the bottom.
- **Changing a role asks for the area it needs.** Making an LGA Coordinator a Leader always failed, because they
  have no ward or polling unit. The pop-up now asks for both. Someone who started as a
  Member can also go back to being one, once no voters are registered under them.
- **New correction requests screen** (CR-0034). What is on record sits beside what was asked for, and it opens on
  what is waiting. On a computer the list stays next to the chosen request; on a phone you see one at a time.
  LGA, Ward and Unit Coordinators can look, and are told who decides.
- **New voters list** (CR-0034). Filters apply as soon as they are chosen, and a filtered list can be shared as a
  link. Each row shows the voter's area and whether they can sign in, with the rest behind a "..." button. On a
  phone it is a simple list: press a voter to open them, or Select to message several, and add fifty at a time.
- **New page for one voter**, with the photo, details, app login, role, organisation and correction requests in
  one place. A paused membership says so at the top, and can be started again there.
- **New home pages for everyone** (CR-0034). Each home opens with the one number that matters: a leader's first
  ten, the people in a coordinator's area, the people a partner brought in, or the whole movement. Under it are
  the few things worth acting on, then the newest voters. Members see the candidates the movement backs where
  they live, and pressing one goes straight to that seat. National staff get a light map with a table beside it
  that works by keyboard.
- **See which voters cannot sign in.** A leader's home says how many need a login or an email, and opens that list.
- A count that fails to load now says so. It used to show 0.
- **One pop-up style everywhere** (CR-0034). Every "are you sure?", temporary password and small form now opens
  in the same pop-up: in the middle on a computer, up from the bottom on a phone. Erasing and deleting ask for
  the person's full name. Messaging voters says first who has no login and cannot be reached.
- **Date of birth is typed**, as day, month and year, instead of picked from a calendar. A date that does not
  exist, such as 31 February, is refused in plain words.
- **Forms with several mistakes list them** as buttons that jump to each box.
- **New offline, failed and not-found pages.** The offline page checks the connection and comes back by itself.
- **Find a person from any page** (CR-0034). Coordinators and partner admins can search by name or
  membership number from the header. It shows up to five voters and three team members, and opens the full
  list. Results follow the same area limits as the voters list, and searches stay out of web addresses.
- **New dashboard menu, header and sign-in page** (CR-0034, ADR-0022). The side menu is grouped, shows
  how many corrections are waiting, and lights up one place at a time. Registering is a button in the header.
  On phones, More is a page instead of a pop-up. Members get a bar across the top on a computer. The logo
  has navy letters on white, where its white letters could not be seen.
- **SQL suites run automatically.** `npm run test:sql` runs every suite in `supabase/tests`
  against production, each in a rolled-back transaction, after any migration production has not
  applied yet; CI runs it on pull requests from this repository (ADR-0019), behind the `production-sql`
  environment. The runner refuses files that could end its transaction and prints errors terse.
  Needs GitHub Actions enabled and the `SUPABASE_DB_PASSWORD` secret in that environment.
- **Copy button beside every generated password.** Creating an account, resetting a password,
  provisioning a login and onboarding a partner all show the password with a Copy button. If the
  browser refuses, the password is selected and the person is told to copy it by hand.
- **A confirm step on one-tap actions**: resetting a password, removing a candidate, and
  deactivating a coordinator or a state.
- **Promote a member from their record** (CR-0009 §3.3). A voter's detail page now has a
  **Role** section showing the role their account holds, with a control to promote them to any role
  below the viewer's own. Upgrading a member was already allowed by `profiles_update` and the
  `changeRole` action, but nothing offered it: the Team page lists only people who already hold
  a role above Member. The page says why promotion isn't possible when the voter has no sign-in
  account or no VIN. No schema change.
  Both role pickers (this one and the Team page's) now draw from one list, `CHANGEABLE_ROLES`,
  shared with the action's schema: a super admin was offered Super Admin, Partner Admin and
  National Coordinator, which `changeRole` always refused.
- **Move a voter between organisations** (CR-0026 Chunk B). The super admin can move one
  rank-and-file member between the core movement and a partner, or between partners, from the
  voter's detail page. A new membership number is issued in the destination, the voter's login is
  re-partitioned, and the move is written to the destination partition's activity log. Staff
  accounts cannot be moved. `partner_id` and `membership_number` stay immutable for every other
  path: the move is a `SECURITY DEFINER` RPC (`public.move_member_to_partition`) behind a
  transaction-local `app.partition_move` flag. Migration 0056.
- **Partner administration tooling** (CR-0026 follow-up). The public "become a partner" form on
  the Think-Winners landing now feeds a real pipeline: submissions land in a new
  `partnership_requests` table (super-admin only; the anonymous form writes with the service role
  after validation, guarded by a honeypot and a per-email dedupe) and notify the super admins.
  A **Requests** view under `/app/admin/partners` tracks each one through new / contacted /
  onboarded / declined, and "Onboard" prefills the onboarding form from the request and marks it
  onboarded on success. On a partner's page the super admin can now **edit** its name and ceiling
  (widening is free; narrowing to a state is refused, in the app and by a DB trigger, if members
  or staff already sit outside it; the code stays fixed, it is in every membership number),
  **add another partner admin**, and **reset a partner admin's password**. Migration 0055.
- **Partner organisations: an affiliated world above the geographic hierarchy** (CR-0026,
  ADR-0018). A partner is an outside organisation that recruits its own people into ThinkWinners
  under its own banner. Two kinds: **political** (a coordinator or candidate for a seat) gets the
  full hierarchical structure the core movement has, its own state/LG/ward/unit admins and
  leaders; **community** (a non-political group) gets a flat member list and a "people brought"
  count. The wall is the point: a partner's members and staff are invisible to the core
  geographic admins (national, state, LG, ward, unit) and to every other partner, while the super
  admin sees every partition clearly. Isolation is one predicate added across the whole RLS scope
  engine (`partner_id is not distinct from private.current_partner_id()`), so a core admin only
  ever sees `partner_id IS NULL` rows; `partner_id` is INSERT-only, fixed at registration. Partner
  members are still full ThinkWinners members: a real polling unit, a login, the standard card,
  their area's candidates, and they still count in the movement total (the National headline now
  reads `public.movement_member_count()`, a SECURITY DEFINER function that deliberately crosses
  every partition), though geographic drill-downs do not show them. Onboarding is a new
  super-admin **Partners** surface (`/app/admin/partners`): create the partner row and its first
  `partner_admin` account, set the kind, the code, and the geographic ceiling (state-level or
  nationwide in v1). Membership numbers are partner-namespaced, `TWM-<CODE>-<STATE>-<LGA>-<seq>`,
  with a per-`(partner_id, lga)` sequence; the core `TWM-<STATE>-<LGA>-<seq>` format is unchanged.
  Global NIN/VIN uniqueness (ADR-0015) now also means **one person belongs to exactly one world**:
  the core movement, or partner X, or partner Y, never two; when a registrar hits that collision
  across the wall, `public.identity_registration_status()` (a `SECURITY DEFINER` coarse check)
  lets the message say "already registered under another organisation" without naming which.
  Deactivating a partner (`partners.status = 'inactive'`) is enforced: a DB trigger blocks every
  new member or staff account in that partition and the app shows the partner's staff a
  suspension screen (with its nav emptied), while existing data and members' logins are untouched
  and reactivation is instant. `identity_registration_status()` returns nothing to a plain member
  caller, so it is not a NIN/VIN existence oracle. Additive migrations 0044-0054, no backfill. `movement_member_count()` is `grant`ed to
  `anon` on purpose, ahead of a future public live-count consumer; there is no unauthenticated
  caller today and it returns only the single aggregate number.
- **Email is required for every voter, plus tooling to fix the members who have none**
  (CR-0025). Member registration (`/app/register`) now requires an email; it was optional, which
  left many members with no way to sign in. Because an address is always present, every member's
  app login is provisioned at registration and the registrar is always handed the one-time
  temporary password. Members registered before the rule keep their empty email, so the members
  roster (`/app/members`) gains a "No email on file" filter with a live count, and a member with
  no email now shows an inline "Add & provision login" field on both the roster row and the
  member detail page. Any non-`member` role may fill in a missing email for members inside their
  own RLS scope (a leader for members they registered, an admin for their geography); the action
  writes only when `email` is null (changing an existing address still goes through the
  correction-review flow), validates and lower-cases it, provisions the login, and records a
  `member.email_added` activity entry. No schema change: `members.email` stays nullable in the
  DB and the requirement is enforced in the app, matching the CR-0017 precedent for phone.
- **Admins can add a missing ward** (CR-0023). The same counter-measure shipped for polling
  units (CR-0018), moved one level up: a ward is a child of an LGA, so LGA-level coordinators and
  above may add one, scoped to their own area (national/super anywhere); ward and unit tiers are
  deliberately excluded (they own a single ward, not the creation of siblings). A new
  `/app/geography/add-ward` page searches an LGA's existing wards before adding, and the ward step
  of the geo picker gains an inline "Can't find your ward? Add it" during account creation. RLS
  (`wards_insert`, migration 0041) is the control; the action mirrors it and dedupes
  case-insensitively (the DB `unique(lga_id, name)` is the backstop). Ward names keep their
  mixed case (place names like "Auna South"), unlike the uppercased polling-unit names, and
  `ward_number` is still assigned by the existing trigger.
- **Super Admin (owner) role** (CR-0015, ADR-0017). A role above National Coordinator, at
  `role_rank` 0, that oversees the whole platform and can create/deactivate/delete any admin,
  including national admins and other super admins. Because every authorization barrier keys on
  `role_rank(target) > role_rank(caller)`, ranking it 0 unlocks acting on national admins once the
  role is added beside `national_admin` in every privileged RLS object (scope engine, `profiles`,
  `members`, `polling_units`, candidacy + the elective-office catalogue, and the activity log) and
  the app role maps. A deliberate peer special-case lets an owner appoint/manage other owners; no
  lower tier can touch a super admin. No new screens: the existing Team page lists national admins
  as manageable and Give app access offers National Coordinator + Super Admin. Additive migration
  (enum value + policy/function/CHECK edits), no data change; the enum value is added in its own
  migration because Postgres cannot add and use an enum value in one transaction.
- **Everyone is a member** (CR-0014, ADR-0016). Staff accounts (admins, coordinators, leaders) are
  now members of the movement too: each holds a real membership record, number, and downloadable
  card, keyed to their **personal home voter registration** (home state/LGA/ward/polling unit) rather
  than their admin scope, which resolves the fact that higher-tier admins have no ward. A self-service
  "Complete your membership" prompt in the app shell routes staff without a record to an onboarding
  page (home polling unit via the geo picker + their details), backed by a `completeMyMembership`
  action that is hard-scoped to the caller (`user_id = auth.uid()`) and reuses an existing profile VIN
  rather than overwriting it. Membership ID + card now appear on every role's home and the account
  page, and the movement counts include staff (fixing the "Members: 1" under-count). No database
  migration: the `members` table already supported a person holding both a profile and a member record
  (ADR-0015).
- **Dashboard feedback & state system.** The `/app` dashboards had good primitives but no rules:
  loading skeletons on only 4 of 17 routes, three different ways of showing success/error, no
  empty-state component, and the action-result shape copy-pasted per form. Foundation added: a
  shared `ActionState` type with `ok()`/`fail()`, a `useActionFeedback` hook that centralises the
  one rule (toast on success, inline on error, with a one-time-artifact exception), and `FormError`,
  `EmptyState`, `Select`, `Textarea` primitives plus `SkeletonList`/`SkeletonTable`. The rules are
  documented in [docs/design/feedback-and-states.md](docs/design/feedback-and-states.md) and pinned
  by the UI Definition of Done. Coverage sweep (loading on every route, `Suspense` on heavy
  sections, forms and empty states migrated) follows.
- **The community's four executive officers are named publicly, on both landings** (CR-0010). The
  layout is deliberately not a four-up card grid: we hold a full profile on the President and a name
  plus an office on the other three, so visual weight tracks office rank rather than pretending the
  four are equally documented. The President takes a spread with both his supplied images, the Vice
  President a double-width cell holding both of theirs, the Secretary and Treasurer a compact pair.
  The hook is specific rather than "meet the team": the President's signature is on every membership
  card the movement issues. One component serves both brands (ink+green on the umbrella, navy+gold on
  Think-Winners) with copy cut for each audience. The client's photographs are shipped as five
  normalised 4:5 crops, which also removed a photographer's watermark that a wider crop would have
  published; `public/leaders/CREDITS.md` records the recipe and what is wrong with the source set.
  - This partially reverses CR-0004, which said the Think-Winners landing would not show "the internal
    leadership chain". That decision is now scoped, in writing, to the **operational hierarchy**
    (National → State → LG → Ward → Polling Unit), which stays unpublished. Executive officers are a
    different thing and help rather than dilute a pitch to a campaign.
- **The umbrella landing uses the real ThinkRich Community logo.** The nav had been showing a
  hand-made "TR" monogram chip and the footer a text wordmark, both placeholders, while the client's
  artwork sat unused in `public/logos/`. The nav and compact footers now pair the real striding-figure
  mark with live text; the landing footer carries the full lockup, which made the tagline beside it
  redundant. Two traps in the source file are handled by the derivation rather than shipped: a **1px
  pale yellow frame baked into its edges**, invisible on white but a hard rectangle on every dark
  surface this brand uses (and `-trim` does not remove it, it stops at the frame), and a blackletter
  name that is illegible below ~120px, which is why small contexts get live text instead of the
  supplied wordmark. Recipe and findings in `public/logos/CREDITS.md`.

- **A full profile page for the President** at `/leaders/president` (CR-0010), carrying the client's
  profile document as an editorial page: a dark masthead with the portraits, the creed, and a record
  block of hard facts, then the narrative with headings set in the left margin and the six
  organizations he leads as a register. It lives on the apex origin, so the Think-Winners landing
  links across to it with `apexHref` (CR-0008).
- **Voter identity is held for everyone, and is unique system-wide** (CR-0009 §3.1, ADR-0015).
  The VIN moves into its own `voter_ids` table keyed by the number itself, referenced by both
  `members` and `profiles`. The client asked us to "set the VIN column to UNIQUE"; that could not be
  one constraint, because admins and members live in different tables and one person is legitimately
  both, so uniqueness is now a primary key instead of a trigger that would have raced. Every VIN is
  stripped of punctuation, uppercased and validated server-side before it is stored, so the same card
  cannot occupy two rows. Required for new members and new admin accounts; the existing fixture rows
  and the twelve pre-existing admin accounts are grandfathered by `NOT VALID` constraints.
- **Members can download their membership card at any time** (CR-0009 §3.5). Rendered server-side
  onto the client's supplied artwork and served through an authorized route, so a card can only be
  fetched by someone RLS already lets see that member, and a frozen or removed membership cannot
  produce a current card. Field positions were measured off the blank template rather than eyeballed.
  Adds `members.gender`, which the card's GENDER line needs.
- **An admin can change the role of anyone below them** (CR-0009 §3.3, ADR-0015), which is how a
  unit coordinator promotes a member to leader. It runs under the caller's own credentials with no
  service role, so `profiles_update` is the authorization boundary rather than an `if` statement.
- **Demotion is supported, with a rule** (CR-0009 §3.3): a leader still holding active members
  cannot be moved out of the role until those members are reassigned. Enforced by a trigger.

### Changed
- **One word for each status** (CR-0034): Active, Paused, Removed, Waiting, Applied, Declined. "Inactive" is now
  Paused, "Deactivate" is Pause account, and states are Open or Closed.
- **Buttons are visible and tappable on a phone.** Secondary and destructive buttons have a tinted
  fill, actions that were small text links are buttons, and buttons, filter chips, tabs, back links
  and header icons are at least 44px tall below the desktop layout. The States page is a card list
  on phones: its table hid the Activate button off the right edge.
- **Less scrolling on a phone.** The Team page picks the level from a dropdown instead of eight
  chips, a voter's page shows their details before the photo, and long names wrap instead of
  being cut off.
- **"Voter" for the people leaders register, everywhere** (CR-0020 follow-up). Screens and messages
  that still said "member" for them now match; "member" is kept for the whole movement. Search
  hints are short enough to read on a phone.
- **The membership card prints the ward's name** (CR-0027). WARD showed `wards.ward_number`, a
  number the system assigned by sorting each LGA's wards alphabetically. It matched no official
  code and contradicted names like "Ward 12 SW9 (II)", which printed as 4 (21 of the 23 wards
  named "Ward N" printed a different number). Confirmed with the client 2026-12-18.
- **The architecture overview describes the app as it is, and the service role has written
  rules.** `docs/architecture/overview.md` is rewritten from the code. ADR-0020 lists the only
  reasons to use the service role, and a lint rule allows importing it only in the files that
  have one. Review F5.
- **One role hierarchy table.** Which roles count as coordinators or national tier, and the
  order the role picker lists them in, are now derived from the rank table the database test
  already checks, instead of being listed by hand in three places. No visible change. Review
  F7 item 5.
- **Label maps follow the database enums.** Partner kinds, partnership-request statuses and the
  three seat kinds are typed from the generated enums, so a new enum value is a type error until
  it has a label, and the seat labels are defined once. No visible change. Review F7 item 14.
- **The home map matches states to the database by code, not name.** The boundary data spells
  some names differently (the FCT needed an alias), so a renamed state would have drawn as
  empty. Shapes now carry the state code and a test pins them to the seeded codes. No visual
  change. Review F7 item 15.
- **National dashboard map counts everyone, by state** (CR-0015 follow-up). The Nigeria map's
  per-state figures now count the whole movement (member records plus staff placed by their assigned
  state), not only registered-voter records, so the map agrees with the "Members" headline and the
  movement total. National and super admins have no state, so they count in the total but sit on no
  state. Labels moved from "Voters" to "Members" throughout the map.
- **Statistics page rebuilt as a movement dashboard** (CR-0015 follow-up). Role-aware KPI cards with
  sparklines and proportion meters; a growth area chart with a labelled y-axis and a called-out total;
  a tier-ladder "Movement makeup"; ranked geographic bars; and member-record health + gender cuts.
  Totals and the geographic breakdown count everyone in the movement (matching the map); the
  demographic and status cuts stay registered-voter-record based, since those fields exist only on
  membership records. Charts are hand-built inline SVG on brand tokens (no new dependency), reveal
  left-to-right on load, and honour reduced-motion.
- **Leaders are no longer capped at ten members** (CR-0009 §3.4). The trigger and function are
  dropped; ten becomes a milestone celebrated permanently on the leader's dashboard rather than a
  ceiling. Eleven documentation sites that described it as a limit were corrected. Note this is not
  cleanly reversible: restoring the cap would freeze any leader already past ten at their current
  count rather than un-registering anyone.
- **Any admin may now create any role below them** (CR-0009 §3.2), so a ward or LG admin can appoint
  a leader directly. This removes a restriction that lived only in application code: `profiles_insert`
  has always permitted it, and the old `NEXT_TIER` table contradicted the database.

### Fixed
- **A temporary password stays on screen until Done.** Pressing Esc a few times closed the pop-up, and the password
  could not be seen again.
- **Super and Partner Admins can add a polling unit.** Their menu showed the page, but it told them their role could
  not.
- **An approved email correction now changes the sign-in email too** (CR-0035). Only the record used to change, so
  people kept signing in with the old address. Both sides are told before they agree to it.
- **A leader's own membership no longer counts towards their first ten**, and the register page counts paused voters
  as the home page does.
- **A role change the database refused is no longer reported as done**, and pausing an account says when it did not
  work. A pause that half worked is undone.
- **Short messages such as "Photo updated" now appear.** They were written for T-025 but the part that shows
  them was never added to the app, so nothing was ever seen.
- Applying a correction says why it was refused, such as an email someone else uses. Before, nothing was said.
- A correction that was saved no longer fails on screen when only the notification could not be sent.
- Reactivating or deleting a voter says when it did not work. Before, nothing happened and nothing was said.
- The voters list no longer says "match your filters" when no filter is on.
- **A list could change by itself after a refused form.** React puts lists back on their first option once a form
  settles, so a second try at a correction could have been sent for the wrong detail.
- **A second bulk message could not be written** without reloading: after one was sent, every new tick cleared at once.
- **Completing your own membership** no longer empties the form when something needs fixing.
- **Numbered wards are listed in number order.** Ward lists sorted by spelling, so "Ward 10" came
  before "Ward 2", "IX" before "V" and "Eight (8)" before "One (1)". Every ward list now sorts
  numbers by value; place names stay alphabetical.
- **Builds no longer depend on Google Fonts.** The three Google typefaces are kept in the project
  instead of being downloaded during each build, which had been failing CI now and then. Nothing
  looks different, and letters such as ẹ, ọ, ị and ụ are still covered.
- **Card text no longer runs off the membership card.** Widths were estimated as half the font
  size per character, which is too narrow for capitals: long values in capitals (ward names, and
  member names typed in capitals) overflowed the right edge. Widths are now measured per
  character. The values were also re-laid out (CR-0027 design review): every value on a card is
  one size, starts on one shared column, and is centred on its label; a long name or ward wraps
  onto balanced lines instead of shrinking on its own. Checked
  in Chrome against every ward and LGA name on record.
- **A removed member's photo and login are always cleaned up.** Removing them happens after the
  database erasure; if that failed it was only logged. The database now records both in the
  same transaction as the erasure, and the app retries until they are gone: right after each
  removal and once a day (`/api/cron/erasures`, which needs `CRON_SECRET` set). Migration 0070.
- **Area checks are answered by the database.** Registering a member, adding a ward or polling
  unit, and giving app access each checked "is this inside your area" with their own copy of the
  rule, and none knew the partner rules. They now ask the database, which answers with the same
  rule its insert policy enforces. For giving app access this is the only check, because the new
  profile is written with the service role. Migration 0069, review F7 item 7.
- **Statistics are counted in the database.** The statistics page fetched every member and
  staff row it could see and counted them in the app server; it now asks the database for
  the figures in one call (migration 0068). Same figures, same scope per role, and no longer
  capped: past 1000 records the old page would have quietly under-counted. Review F8.
- **Every stored phone number is proven to be in +234 form.** The format checks on profiles
  and members only covered rows written after they were added; they now hold for every row.
  Partnership requests had no check: one old request with a local number was rewritten to
  +234 and the same check now applies. Migration 0067, review F7 item 10.
- **One rule for a person's name, held by the database too.** The six forms that take a full
  name now share one rule (2 to 120 characters; it had no maximum), and the database checks the
  same bounds on members, profiles and candidacies. A name correction outside them is refused when
  filed. Existing names are 8 to 35 characters, so nothing changes for them. Review F7 item 11.
  Migration 0066.
- **Server secrets are validated in one place.** The service-role key and the VAPID keys are
  read only through `lib/env.server.ts` (a lint rule enforces it). Unset still means "not
  configured" as before; a value that is set but malformed now fails with a message naming the
  variable, never its value. Review F7 item 16.
- **One way to create an account.** Give app access, new staff accounts, partner admin
  onboarding and the dev national-admin bootstrap each had their own copy of "save the card,
  create the login, insert the profile, roll back on failure", and the copies had drifted (F6 was
  one). They now share `lib/accounts.ts`, which makes `partner_id` a required field. The dev
  bootstrap now also marks its temporary password as one to change at first sign-in. Review F7
  item 1.
- **A member's login link can no longer be rewritten, and deleting a membership only removes a
  login that belongs in the deleter's scope.** Staff could change `members.user_id` on any member
  in their scope, so they could point a long-paused member at someone else's login and then
  permanently delete that login with the membership. The link now changes only through the
  service role (giving a member app access) or the database's own functions. `delete_member`
  removes a login only when it is a member-role profile the caller can see; anything else is just
  unlinked. Found by a security review of 0063; the older code had the same hole. Migration 0064.
  A second review found the same link could still be set when inserting a member; 0065 closes
  that too, so only the service role and the database's own functions ever write it.
- **Pausing, reactivating and deleting a membership each happen in one step.** These used to be
  chains of up to a dozen separate service-role writes, so a failure part-way could leave a
  frozen member with no open request, or a reactivated member whose request still read "frozen".
  They are now database functions (`request_opt_out`, `cancel_opt_out`, `reactivate_member`,
  `delete_member`) that check the caller's ownership or role and scope themselves and write
  everything together. The 30-day retention window is defined once, in the database. Deleting
  the member record of a staff member now only unlinks their staff login instead of trying to
  delete it. Review F1/F2.
  Migration 0063.
- **Correction reviews are one database transaction, and nobody can review a request twice.**
  Approving a correction used to apply the value and then mark the request in two separate
  service-role writes, with no check that it was still pending: two reviewers could both act on
  it, and a failure between the writes left a changed member with a pending request. Submit and
  review are now database functions (`submit_change_request`, `review_change_request`) that check
  the caller's role and scope themselves, lock the request, and write the value and the decision
  together. Marking notifications read uses the member's own session, limited by RLS to their
  rows and to `read_at`. A malformed date of birth is refused when the request is filed, not at
  review. Review F1/F2. Migration 0062.
- **Seven SQL test suites had stopped running.** Their staff fixtures used the profile status
  `frozen`, which 0060's `profiles_status_allowed` check rejects. They now use `inactive` and all
  15 suites pass.
- **Partner membership cards show the whole number.** Partner numbers have five parts and the
  card only knew how to split four, so the number was cut off with an ellipsis
  (`TWM-ABC-OY-10-0000...`). It now breaks onto two lines like core cards (`TWM-ABC-OY-` /
  `10-000003`). Core cards are unchanged. Review F7 item 3.
- **One name for each role.** The Team page, Give app access, KYM and role-change messages said
  "ward admin" / "lg admin"; everywhere now uses the glossary ("Ward Coordinator", "LGA
  Coordinator"). A role that could not be loaded shows blank instead of "Member". Review F7
  item 2.
- **The public partnership form checks the phone number.** It is still optional, but when given
  it must be a Nigerian mobile number and is stored as `+234...`, like every other form. It used
  to accept any text up to 50 characters. Review F7 item 12.
- **Closing a state by hand now sticks, and reactivating a State Coordinator reopens their
  state.** The switch on the States page is a recorded override (`closed_by_admin`, migration
  0061): appointing or reactivating a state admin no longer silently reopens a state an admin
  closed. Deactivating the last state admin already closed the state; reactivating them now
  opens it again unless an admin closed it by hand. Review F7 item 4.
- **A failed account lookup no longer turns into "you can't do that" anywhere.** Every page and
  action now gets the signed-in user from one place (`lib/auth/caller.ts`). A failed lookup shows
  the error page with a retry, or "We could not confirm your account just now", instead of a
  wrong role, a refusal, or (in member reactivate and delete) carrying on with an unknown role.
  The layout no longer shows a false "complete your membership" prompt or the full navigation to
  a partner it could not load. The proxy verifies the session token locally instead of calling
  the Auth server on every request. A lint rule blocks new ad-hoc lookups. Review F3.
- **The 18+ check agrees with the database on the birthday itself.** It compared a UTC-midnight
  date with the current local time; it now compares calendar dates like the members_min_age
  trigger, including Postgres's 29 February rule. Registration had its own copy of the check,
  now removed. `lib/sql-parity.test.ts` pins `ROLE_RANK`, SQL activity keys, and the VIN, phone
  and partner-code patterns to their SQL definitions (review F3 item 5, F7 items 9, 10, 13).
- **Rules that lived only in app code now also hold in the database or the build** (review F7):
  - A super admin registering into a closed state gets the "Activate it" message, not the
    coordinator one (`isNationalTier` instead of `=== "national_admin"`).
  - `change_requests.field` no longer accepts `vin`, matching the app's list. A test now pins
    the two lists together (migration 0060).
  - `profiles.status` only accepts `active` or `inactive` (migration 0060).
  - The service-role, push, notify, activity and states modules import `server-only`, so a
    client import fails the build instead of relying on a comment.
- **The voting reminder names the LG Chairman candidate again.** It still read the `candidates`
  table that migration 0016 replaced with `candidacies`, so every reminder fell back to the
  generic title. It now reads published LG Chairman candidacies. Found by typing the Supabase
  clients with the generated `Database` types, which they had never used (review F7 item 17).
- **Home page totals are counted in the database.** "Everyone in the movement" and the national
  map used to download every staff id and member row to count them in the app, and would have
  undercounted silently past PostgREST's 1,000-row limit. Two scoped SQL functions
  (`movement_total_in_scope`, `movement_by_state`, migration 0059) now return the figures under
  the caller's own permissions. Review finding F8, cause 2.
- **Dashboards and lists load much faster.** The database permission rules for members and
  profiles looked up the signed-in user again for every row they checked. They now read it once
  per query (migration 0058, same rules). Counting all members as the super admin went from
  228 ms to 16 ms. Review finding F8, cause 1.
- **Two SQL test suites run again.** `rls_test.sql` and `elective_offices_rls_test.sql` had
  stopped at their seed data since the VIN rule (0024); their fixtures now carry VINs, and two
  stale expectations were updated to CR-0017 item 7 (coordinators register members).
- **Accounts a partner admin creates now stay inside the partner.** "Give app access" saved the
  new account with no partner, so it joined the core movement and skipped the partner's state
  ceiling. It now stamps the caller's `partner_id`, refuses a state outside the ceiling before
  creating a login, and refuses community or suspended partners (the page hid the form from
  community partners, but the action did not check). No account had been created this way in
  production. Review finding F6.
- **Wrong dashboard or "your role cannot ..." right after sign-in.** A failed profile read was
  treated as "no profile", which then became a role: a super admin saw the member home
  (`role ?? "member"`), and new-account said "Your role cannot create accounts", until a hard
  refresh. Reproduced in production on 2026-12-16. New `lib/auth/caller.ts` (`getCaller()`) looks
  up the user and profile once per request (shared by the layout and the page through React
  `cache`), retries a failed read (up to 3 attempts, waiting 0.5 s then 1 s), logs the Supabase error code, and reports an error rather
  than a role. Home, new-account and register now throw into the error boundary on a failed lookup
  instead of rendering for the wrong role. The `/app` and stats error pages now use Next 16's
  `unstable_retry()`, so "Try again" re-fetches from the server (`reset` only re-rendered the
  client). The remaining pages still use their own lookups and move over incrementally (finding F3,
  `docs/architecture/reviews/2026-12-15-architecture-review.md`).
- **Registering a voter could permanently fail on a perfectly valid VIN** with "enter the
  19-character number from the voter's card." `voter_ids` has only ever had an INSERT RLS policy —
  0029 dropped SELECT outright and neither it nor UPDATE was ever recreated. Registration wrote the
  VIN via upsert (deliberately, since the same card may already have a row via ADR-0015), but every
  flavour of `ON CONFLICT` needs to resolve the conflicting row against a SELECT policy that doesn't
  exist, so RLS refused both `DO UPDATE` and `DO NOTHING` whenever the VIN already existed (a
  legitimate re-registration, or a retry after an earlier failed attempt) — and every failure was
  reported as the generic VIN-format message regardless of cause. Registration now does a plain
  `INSERT`, which never consults RLS about the existing row, and treats the resulting `23505`
  (duplicate VIN) as success rather than an error.
- **A state closes for registration when it loses its last State Coordinator.** Noticed on the
  national map: Ogun and Oyo were shown as active with no coordinator and nobody registered. Their
  coordinators had been created, which opens the state, and then permanently deleted. Deleting an
  account only removes the auth user, so nothing reversed the activation, and both states sat open
  for member registration with nobody supervising them. The invariant was enforced on one edge only.
  It now holds on both: a trigger closes a state when its last coordinator is deleted, deactivated,
  moved, or given another role, and it logs why, because the absence of any such entry is what made
  the original case impossible to explain. Deliberately one-directional. The database only ever
  closes a state, never opens one, so the national coordinator can still hold a state shut while it
  has an admin or open one ahead of an appointment. Both opening paths (create and promote) now share
  one helper and log too; promoting someone to State Coordinator previously left their state shut,
  blocking registration there.
- **Active states on the national map are drawn inside their own borders.** The green status stroke
  was centred on each boundary, so half of it painted the neighbouring inactive state, and two active
  states that share an edge (Ogun and Oyo) merged into a single silhouette that contradicted the
  "2 of 37" beside it. The status border and the gold hover/selection border are now clipped to the
  state's own shape, and an active state carries a green wash so the fill says something too rather
  than looking identical to every inactive state with no members.
- **Leader verification actually works** (CR-0009 §3.6). It was reported as "not functional" and it
  was: `leader_kym_codes` held zero rows against fourteen profiles, because nothing ever minted a
  code. A leader had to find `/app/kym` and press a button, and nobody had, so every check correctly
  returned "not verified". Codes are now minted by the database whenever a leadership profile is
  created or promoted, and every existing leader and admin was backfilled.
- **Verification no longer depends on the service-role key.** The lookup moved to a `SECURITY
  DEFINER` function that returns only the holder's public identity, so a deploy missing
  `SUPABASE_SERVICE_ROLE_KEY` no longer 500s the whole feature.
- **Member profiles were invisible to every admin.** They were created with no geographic scope while
  the read and write policies both test exactly those columns, so `profile_in_scope` returned NULL
  for anyone but the member themselves. Found while planning the upgrade system, which could not
  have worked without fixing it. Scope is now backfilled and kept in step by a trigger.

### Changed
- **The product now lives on two origins** (CR-0008, ADR-0014). `thinkrichcommunity.com` serves the
  ThinkRich Community umbrella landing and nothing else; everything Think-Winners — its landing, now
  at the root, plus `/login` and every `/app` dashboard — moves to
  `thinkwinners.thinkrichcommunity.com`. One Vercel project and one build still serve both: the
  proxy branches on the `Host` header, redirecting misplaced paths (307, so a rollback is not stuck
  in browser caches) and mounting the Think-Winners subtree at its own origin's root. The routing
  table is a pure function with a unit-tested truth table, and the cross-origin link helpers are
  generated from the same definition, so a link cannot drift from the routing.
  The apex keeps one "Member login" link into the subdomain.
  Setup and rollback: [deployment.md](docs/engineering/deployment.md).
- **The split is configuration, not code.** `NEXT_PUBLIC_APEX_HOST` and
  `NEXT_PUBLIC_THINK_WINNERS_HOST` enable it; with either unset it is a no-op and every surface
  stays on one origin, which is what local dev and Vercel previews need. Unrecognised hosts, such as
  preview URLs, are left unsplit rather than redirected into production. Unsetting both is also the
  documented rollback.
- **The PWA narrowed from the whole origin to `/app`.** Service workers are origin-scoped, and after
  the split the root layout also renders a marketing site with nothing to install, so the registrar
  moved out of the root layout into the app shell and both it and the manifest now scope to `/app`.
  The manifest re-brands to Think-Winners navy (ADR-0008), since navy is what the installed app
  opens into. No install base existed to migrate.

### Added
- **Full elective-office coverage** (CR-0007, ADR-0013, migrations `0016`–`0018`). All seven offices
  Nigerians elect are now modelled, not three: President, Senate, House of Representatives,
  Governor, State House of Assembly, LG Chairman and Councillor. Offices, parties, elections and
  constituencies are **admin-editable reference data**, so the national admin can add and correct
  positions and dates without a deploy. `office_types.constituency_kind` declares what geography a
  seat is elected from, and scope validation, the member view and the permission check all branch
  on it. Seeded with INEC's 21 registered parties and the revised 2027 timetable (16 Jan / 6 Feb).
  Background: [nigeria-elective-offices.md](docs/project/nigeria-elective-offices.md).
- **Candidate permissions by geographic containment.** An admin may write a candidacy only if its
  constituency sits inside their own scope; national admin's scope is the country. Enforced in
  Postgres (`private.candidacy_in_scope`) on insert, update and delete, with candidacy writes going
  through the caller's client rather than the service role, so RLS is the real gate.
- **Members can browse any area's candidates**, defaulting to their own ward. `/app/vote` now lists
  every race that applies to a place, most local first, with all uploaded candidates per race and
  the movement's own pick marked. This is an awareness surface: nothing casts or counts a vote.

### Changed
- **The National Coordinator is no longer scoped anywhere in the app.** The database already
  treated them as unscoped; application code did not. They can now **create any role below them at
  any geography** (previously State Admin only, via a `NEXT_TIER` table) using a full
  state → LGA → ward → polling-unit cascade, and **manage every tier on the Team page**
  (previously State Admins only). Provisioning is now two explicit rules matching `profiles_insert`:
  the target must rank below the caller, and its path must sit inside the caller's scope. The
  national admin has no scope, so the second rule does not bind them. Other admins are unchanged:
  next tier down, own scope only.
- **The National Coordinator can register a member** into any polling unit in the country
  (migration `0019`), optionally attributing them to a leader there so the member stays inside the
  leadership chain. This also corrected the **≤10-members cap**, which counted by `registered_by`
  regardless of role and so would have capped the Coordinator at ten: the rule is "a *leader* may
  hold at most 10 active members", so it now applies only when the registrar is a leader. A member
  attributed to a leader still counts against that leader.
- **Ward Admins can reach the candidates screen**, since they own their ward's councillor race.
- **`candidates` replaced by `candidacies`.** The `candidate_level` enum
  (`presidential`/`state`/`lg`) and the one-candidate-per-scope unique indexes are gone; multiple
  candidates per race are now allowed. The old table held 0 rows, so nothing was migrated.

- **Electoral constituencies imported** from INEC's own workbook (T-031): **1,459** rows, being 109
  senatorial districts, 360 federal constituencies and 990 state constituencies, with names and
  codes. Senatorial LGA membership landed for **22 of 37 states** (427 links), so **5,017 wards now
  resolve to a senatorial district** and Senate races appear for members in those states. Extracted
  by `scripts/extract-constituencies.py`, imported by `scripts/import-constituencies.mjs`, both
  idempotent. Provenance and coverage: [docs/project/data/constituencies](docs/project/data/constituencies/README.md).
- **Elective-office RLS test suite** (`supabase/tests/elective_offices_rls_test.sql`): every role
  against every office kind, including the three overlay shapes that containment has to tell apart
  (a constituency inside one LGA, one spanning several, one that is ward-split), plus catalogue
  write-protection, draft/published gating, the scope triggers and the resolver.

### Fixed
- **`rls_test.sql` counted every member in the table**, so its expectations broke as soon as
  production held any real member. It now counts only its own fixtures.
- **Removed a stray `Seed LGA`** (Lagos, code `SEED`) inserted outside the migrations during early
  bootstrapping (migration `0020`). Geography counts now match the official figures exactly:
  **774 LGAs / 8,793 wards / 119,971 polling units**.

### Known gaps
- **House of Reps and State Assembly races still resolve for nobody.** Their constituencies exist
  and candidates can be attached to them, but no ward maps to one yet. Senate resolves in 22 of 37
  states. Finishing this needs a reviewed LGA alias table (the 2010 workbook and our 2015 LGA names
  spell ~40-60 LGAs differently) and, for state constituencies, INEC's ward-level delimitation,
  which is a different document. Tracked as **T-031b**.
- Our polling-unit reference data is a generation behind INEC's (119,971 held vs 176,846 in use).
- **Activity log (national)**: an append-only `activity_log` (migration `0015`) with a read policy
  scoped to active National Coordinators and **no insert policy at all**, so only the service role
  can write (no user JWT can forge an entry). `lib/activity.ts` records best-effort (never throws,
  never blocks the action). A new `/app/logs` shows the feed with plain-language labels and filters.
  Wired: member registered, account deactivated/reactivated/deleted, state activated/deactivated,
  correction applied/declined.
- **Nigeria map on the National home**: an interactive SVG choropleth shading states by member
  count (navy scale), with a selectable side panel (members + leaders per state). Boundaries are
  precomputed to SVG paths at build time (`scripts/build-nigeria-map.mjs`), so the app ships **no
  runtime map library**. Source: geoBoundaries gbOpen NGA ADM1, CC BY 4.0.
- **Account page** (`/app/account`): every role can see their own name, role, email and area, and
  **change their password**. Fixes coordinators having no account surface (the account menu
  previously sent every role to the member-only profile page).
- **Permanent account delete** in Team: gated by a typed-name confirmation and refused (in plain
  words) while the account still holds members. The database `RESTRICT` foreign key is the backstop.
- **Login password show/hide** toggle (reusable `PasswordInput` + an `Input` trailing slot), and the
  ThinkRich logo mark now sits beside the wordmark in the dashboard sidebar and mobile header.

### Fixed
- **`createAdminClient()` now fails readably** when `SUPABASE_SERVICE_ROLE_KEY` is missing on a
  deployment, instead of an opaque 500. Pages that only need it for extras degrade (photos hidden, a
  "not configured" notice on Candidates/States); provisioning actions return the message inline.

### Added
- **Loading, error and not-found states across the app** (UI/UX overhaul Phase 5): the app had **no**
  `loading.tsx`, `error.tsx` or `not-found.tsx` anywhere, so every data page rendered with no loading
  feedback and any thrown error or `notFound()` fell through to Next's raw defaults. Adds a
  reduced-motion-aware `Skeleton` primitive plus skeletons shaped like the real content for the app
  segment, Members, Correction requests and Statistics (each announced to assistive tech via a
  `role="status"` region, with the boxes themselves `aria-hidden`); a plain-language **error boundary**
  ("Something went wrong", Try again / Go to home, showing only the digest, never the raw error); and a
  **not-found** page whose wording deliberately does not distinguish "does not exist" from "outside your
  area", so it never confirms a record RLS is hiding.
- **Skip to content link** in the app shell: the sidebar precedes the content in the DOM, so keyboard
  users can now jump past it. Sidebar and bottom-nav destinations also gained explicit
  `focus-visible` rings, matching the rest of the app instead of relying on the browser default.

### Changed
- Team roster: an empty area read as a bare dash; it now reads **"No area set"**.

### Added
- **Correction request review queue** (`/app/corrections`, UI/UX overhaul Phase 4): every correction
  a member has asked for, across the coordinator's scope, in one place. Previously these could only
  be found one member at a time on that member's detail page, and the Home KPI pointed at the member
  list. Shows the member (linked), the field, the new value and their reason, with **Approve & apply
  / Decline** inline plus a *Recently decided* section. Deciding is restricted to State and National
  Coordinators (re-checked server-side in `reviewChangeRequest`); lower tiers see the same queue
  read-only. Wired into coordinator nav, the Home KPI and a quick-action tile, and the review action
  now revalidates the queue and Home.

### Changed
- **UI/UX overhaul Phase 4 (coordinators):** Statistics dropped the last database wording, so
  `Frozen` / `Deleted` now read **Paused** / **Removed**.
- **UI/UX overhaul Phase 3 (leader experience):** the rules the database already enforced are now
  visible before a leader starts typing. **Register a member** leads with capacity (`3 of 10` +
  progress), replaces the form with a clear notice when the leader is **at the 10-member cap** or
  when their **state is not activated yet**, and groups the eight fields into *Member details*,
  *Bank details* and *Login*, each explaining why it is asked. **My members** reads `3 of 10 active`
  and only renders the Actions column when a member is actually paused (it was an always-empty
  column). **Member detail** reads in plain language ("Not provided", "Area", "Correction requests"
  with *Waiting for review / Applied / Declined*). Mobile nav tabs gained short labels, since five
  leader destinations share a 390px bar.
- **App UI/UX overhaul (Phase 1 + 2):** the member app moves from a flat list of links to a real
  product. Added a navigation shell (`components/app-shell/`): desktop sidebar + mobile bottom tabs
  driven by the caller's role, plus a header with a notifications bell (unread badge) and account
  menu. `/app` is now a role-aware home (member / leader / coordinator dashboards). Redesigned the
  **login** into a split brand layout (green ThinkRich panel + navy Think-Winners sign-in card).
  Polished the member surfaces: **Who to vote for** leads with the local chairman; **My details**
  (renamed from "Your profile") reads in plain language. Introduced a plain-language glossary
  (`lib/terms.ts`) and updated `StatusPill` (`frozen → Paused`, `deleted → Removed`,
  `rejected → Declined`).
- **Removed dark mode (light-only, for now):** dropped the theme toggle, the `@media dark` /
  `[data-theme="dark"]` token blocks, and the pre-paint theme script. May return for the dashboard.
- **ThinkRich → black + green** (CR-0006 / ADR-0010, amending ADR-0008): the ThinkRich umbrella
  (root site + member app + shared UI primitives) rebrands from navy + gold to a near-black `ink-*`
  scale + the **logo green** (`green-*` re-sampled from the ThinkRich Community logo). Root
  components swap `navy-* → ink-*` and `gold-* → green-*`; the member app/primitives get it via the
  semantic tokens (light + dark). **Think-Winners keeps navy + gold** (untouched).
- **Premium pass (root):** replaced the philosophy four-cell grid with a connected "one idea,
  four moves" flow whose links draw in on scroll; finished purging em dashes from the remaining
  user-facing copy (page titles, meta descriptions, form messages, login). Fixed the `#community`
  image alt to match the photo.
- **Premium copy + component pass:** rewrote the marketing copy into scannable fragments and
  purged em dashes from all user-facing copy. Replaced the Think-Winners process timeline with an
  interactive step-through "journey" (one step in focus at a time), and reframed "What we bring"
  from an eight-item list into three themed capability cards (the vital few).
- **Type system** (ADR-0009): replaced the scaffold's Geist with **Hanken Grotesk** (body) +
  **Zodiak** (ThinkRich display, self-hosted Fontshare serif) + Fraunces retained for
  Think-Winners; per-surface display face via `--font-display-face`. Removes the "AI-default"
  Geist tell. JetBrains Mono still carries numerals pending consolidation onto Hanken tabular-nums.
- **ThinkRich landing polish:** wired client-generated hero photography (optimised), removed the
  per-slide eyebrow labels, set the slider cadence to 5s, and fixed `#join`'s self-referential CTA.
- **Mobile-first restructure:** Think-Winners rebuilt from 9 sections to 6 (dropped the redundant
  reach band, folded benefits into "what we bring", merged vision + principles), and both landings
  compacted (Think-Winners ~13.4→8.9 phone screens; root ~8.4→6.8). Added cross-nav CTAs
  (ThinkRich → Think-Winners, and Think-Winners → back to ThinkRich).
- **Rule:** banned em dashes project-wide as an AI tell (authentic-design.md).

### Fixed
- Arms explorer: guard the mobile-accordion collapsed state (`active = -1`) so the desktop
  panel and deep-link URL effect no longer crash on `arms[-1]`; the mobile accordion now uses
  its own state and starts collapsed.
- Hero slider: auto-advance no longer freezes on hover/focus of the full-screen hero (explicit
  Pause/Play only); each segment's progress restarts from 0; completed segments stay filled.
- Gated the internal `/think-winners/organization` page — 404s in production unless
  `ENABLE_INTERNAL_PAGES=1` (T-022), on top of its existing noindex.

### Added
- Voting-reminder campaign (T-026, N1): a leader/admin can **send a voting reminder** from
  `/app/notifications` that fans out to every member in their scope with a login, **personalised by
  LGA** — naming their LGA chairman candidate where one is set ("Voting reminder: your LGA chairman
  candidate is Ada Chairman") and linking to their `/app/vote` screen. Members in LGAs without a
  candidate get a generic nudge. This is the **manual** trigger; a scheduled variant would call the
  same logic from an edge function on a pg_cron schedule (noted, not built). Verified live (leader
  sent → member received the personalised reminder).
- Leader verification / KYM (T-010, migration `0014`): a `/app/kym` page where a leader/admin mints a
  personal, no-ambiguous-character code (`ABC-DEF-GHJ`) to share, and verifies another leader by
  entering their code — returning a clear **verified** (name, role, geography) or **not verified**
  result. Only **active** leaders verify (a deactivated one fails). New `leader_kym_codes` table (one
  per leader; RLS: read own); verification runs through a service-role action that returns only the
  leader's public identity, never the code table. Verified live (generate → verify a real leader →
  reject a bogus code).
- In-app notifications (T-023, migration `0012`): a notification centre at `/app/notifications` (own
  notifications, newest first, unread markers, mark-read / mark-all-read) plus an **unread badge** on
  `/app`. Leaders/admins can **send an announcement** that fans out to every member in their scope
  who has a login (recipients resolved through the sender's RLS-scoped member view; fan-out insert
  via the service role). Wired the first system event: a **change-request decision notifies the
  member** (N3). Per-recipient `notifications` table (RLS: a user reads only their own); sending +
  mark-read go through service-role actions. Web Push (Q4) is a later layer over the same rows.
  Verified live (leader announcement → member received it, unread badge, mark-read clears it).
- Admin management (T-021): a scoped `/app/admin/team` where an admin views and **deactivates /
  reactivates the tier directly below them** (national → state admins, state → LG admins, LG → ward
  admins, ward → unit coordinators, unit coordinator → leaders), reusing the `NEXT_TIER` map.
  Deactivating sets the profile status **and bans the auth user**, so their sign-in is blocked
  immediately; reactivating reverses both. The list is RLS-scoped (an admin sees only their own
  scope); the action re-checks in code that the target is exactly the direct tier below. Verified
  live (national deactivated a state admin: status inactive + auth-banned; reactivate reverses).
- Member change-requests + leader photo upload (T-006 completed, migration `0011`): a member can
  **request a correction** to one of their details from `/app/profile` (name, DOB, VIN, email, bank
  details) with a reason; a **state-level admin reviews** it on a new member detail page
  (`/app/members/[id]`) and, on approval, the value is **applied to the member record** (DB triggers
  still guard age/uniqueness). The member sees their own requests' status. That detail page is also
  where a **leader/admin uploads a member's passport photo** (the counterpart to member self-upload,
  for members without a login), reusing the private `member-photos` bucket. New `change_requests`
  table (allowed fields enforced by a DB check; one open request per field) readable by member +
  in-scope leaders/admins (RLS); submit/review/upload go through service-role actions with authz
  re-checked in code. Roster member names now link to the detail page. Verified live end-to-end
  (member submits → admin approves → value applied; leader photo upload).
- Candidates + member voting view (T-007, migration `0010`): a member's hero screen at `/app/vote`
  shows the movement's candidates for **their own geography** — their **LGA chairman** (the hero),
  their **governor**, and the **president** — each with photo, party, running mate, and slogan, and
  a graceful "not announced yet" state. Admins manage the one candidate for their scope at
  `/app/admin/candidates` (national → presidential, state admin → their state, LG admin → their
  LGA), including a photo upload to a new **public** `candidate-photos` bucket. New `candidates`
  table (`level` presidential/state/lg with matching geography; one per scope) readable by any
  signed-in user (RLS); writes go through service-role Server Actions that derive level+geography
  from the caller's role/profile (never the form). Verified live: national admin published the
  presidential candidate; a member saw all three, hero = their LGA chairman. **The office taxonomy
  (presidential/state/lg) + fields follow the documented data-model; the client should confirm the
  exact set.**
- Member profile + passport photo (T-006, partial): a signed-in member has a profile at
  `/app/profile` showing their details (name, membership number, status, DOB, email, polling-unit
  path, all read-only) and can upload/replace their **passport photo**. Photos live in a new
  **private** Storage bucket `member-photos` (migration `0008`, 5 MB, JPEG/PNG/WebP): all access is
  server-mediated. The service role writes (authorized in code by confirming the row is the caller's
  own, since members can't update their row under RLS), reads use short-lived signed URLs, and no
  `storage.objects` policies exist so nothing else can touch the PII. Verified live (member uploads,
  renders, persists). Deferred: leader-side photo upload and the details change-request flow.
- Member login provisioning (T-017): a registered member can now be given their own login. A member
  needs three linked things to be recognised by RLS — an `auth.users` row, a `profiles` row with
  `role = 'member'`, and `members.user_id` — so provisioning creates all three via the service-role
  client (with rollback if any step fails) and returns a one-time temporary password. It runs
  **automatically at registration when an email was captured** (the temp password shows on the
  success screen beside the membership number; a provisioning failure is a note, never a failed
  registration), and on demand from the roster's new **Login** column ("Provision login" for members
  who have an email but no login yet; "Enabled" once done; "No email" otherwise). Authorization is
  re-checked in code by reusing RLS visibility (if the caller can see the member, they may manage
  it) and refusing members. Verified live: registered with email → member signed in with the temp
  password; roster button provisioned a login end-to-end.
- National-admin bootstrap (T-016, ADR-0012): a **dev-only** page at `/dev/national-admins` that
  creates, lists, and deletes national admins with a generated temporary password, solving the
  chain's start point (nothing sits above a national admin). Gated strictly on
  `NODE_ENV !== "production"` — the page `notFound()`s and every Server Action refuses in a prod
  build (verified: prod returns 404, dev returns 200); it lives outside the proxy-gated `/app`
  because bootstrapping runs with no session. Production's first national admin is a deliberate
  one-time DB seed instead (ADR-0012). Extracted the shared `generateTempPassword` helper. Verified
  live: created an admin, signed in as them, reached the provisioning page, deleted them (auth user
  + profile both removed).
- Admin account provisioning (T-015): an admin creates the **next tier down** within their own
  scope at `/app/admin/new-account` (National→State→LG→Ward→Unit-coordinator→Leader). The Server
  Action re-enforces the same hierarchy the RLS `profiles_insert` policy does, because the
  service-role client used to create the auth user + profile bypasses RLS; the chosen geography is
  validated to sit inside the caller's scope, and a temporary password is returned once (change on
  first sign-in). The auth user is rolled back if the profile insert fails (no orphan users). The
  admin service-role client is isolated in `lib/supabase/admin.ts` (server-only by convention +
  runtime env guard). Deferred: member login provisioning (invite flow). Verified live end-to-end
  (National provisioned a State admin, who then signed in and saw only their in-scope LGAs).
- Member roster (T-006a): a scoped list of members at `/app/members` — a leader sees the members
  they registered, admins see their geography, all via RLS (no app-side scope logic). Responsive
  table (desktop) / cards (mobile) on the primitives, with the membership number, registered date,
  and status; empty state + a "View members" entry on `/app`.
- Member registration (T-004): a leader registers a member via a server-validated form. Geography
  is auto-derived from the leader's own polling unit; the membership number `TWM-<STATE>-<LGA>-<seq>`
  is assigned atomically by the DB (per-LGA counter + BEFORE INSERT trigger). Enforces NIN
  uniqueness, age ≥18, and the ≤10-active-members cap, with friendly errors. Email is captured for
  the member's future login account. Deferred: passport-photo upload (needs Storage) and provisioning
  the member's login account (invite flow). Verified live end-to-end (numbers, sequence, invariants).
- Authentication (T-003, ADR-0011, resolves Q1): **email + password** sign-in via Supabase Auth.
  Server-validated `signIn`/`signOut` actions, a login form on the (now black + green) primitives,
  a safe `next` redirect, and sign-out + role display on `/app`. No public sign-up (accounts are
  provisioned). Login-page + invalid-credentials e2e; happy path verified with a provisioned account.
- Identity + membership + hierarchical RLS (T-001b): corrected geography to `polling_units`
  (child of ward, CR-0002); `profiles` + `members` with the `role`/`member_status` enums and the
  invariants (immutable `TWM-<STATE>-<LGA>-<seq>`, unique NIN, age ≥18, ≤10 active/leader,
  geographic consistency); full hierarchical RLS (National→…→Member) with role-rank provisioning
  (no privilege escalation) and member self-reads only. Helpers live in a non-exposed `private`
  schema (security advisors clean). Verified by `supabase/tests/rls_test.sql`; types regenerated.
- Dual-brand palette (T-014, from CR-0001): **ThinkRich Community = navy**, **Think-Winners
  Movement = green**, switched via `data-brand` (only the primary hue + focus ring change; gold
  accent, neutrals, surfaces, status shared). Added an AA-verified `green-*` scale (green-700
  `#15602E` = 7.65:1 both ways), light/dark variants, a brands demo on the gallery, and an E2E
  asserting the switch. Recorded in ADR-0007 (amends ADR-0006). Green is provisional pending the
  official asset. Also re-applied Q5/Q6 roadmap resolutions lost in the parallel-merge churn.
- Database foundation (T-001, geography): `states → lgas → wards` + `units`/`unit_wards` schema
  with reference-data RLS (world-readable, service-role writes); the **37** states (36 + FCT)
  seeded; generated types (`lib/database.types.ts`); and a documented LGA/ward **import path**
  (`supabase/README.md`) pending an authoritative dataset. Membership-number format confirmed
  (`TWM-<STATE>-<LGA>-<seq>`); duplicate-registration key deferred (soft-warn now). Migrations in
  `supabase/migrations/` applied to the project; security advisor clean. Identity (`profiles`,
  `members`) + hierarchical RLS follow in the next migration.
- Test tooling (T-013): **Vitest** + React Testing Library (unit/component) and **Playwright**
  (E2E on a dedicated port), with `test` / `test:watch` / `test:e2e` / `typecheck` scripts and a
  **GitHub Actions CI** workflow (lint → typecheck → unit → build, plus an E2E job) on every PR.
  First tests: `cn`, `Button`, `Input`, `StatusPill` (14 unit) + a home/theme-toggle E2E (2).
- Fixed a hydration warning by adding `suppressHydrationWarning` to `<html>` (the no-flash theme
  script sets `data-theme` before hydration) — surfaced by the new E2E.
- Base UI primitives (T-012) in `components/ui/`: `Button` (6 variants, 3 sizes, loading/disabled),
  `Input` (label/hint/error + a11y wiring), `Card`, `StatusPill` and `RoleBadge` (icon+text, never
  colour alone), `RecordCard` and `DataTable` (the mobile-card / desktop-table building blocks) —
  all token-driven and accessible; a `cn()` helper; a component gallery home page. No automated
  tests yet (blocked on T-013).
- Design tokens implemented in code (T-011): brand navy/gold scales + semantic tokens as
  Tailwind v4 utilities in `app/globals.css`, light/dark theming via `data-theme` with a
  no-flash inline script and a `ThemeToggle`, real project metadata, and a token-verification
  home page. Verified: lint + production build pass; both theme rule-sets compile.
- Governance hardening: intellectual-honesty/pushback rule (AGENTS.md §8 + reviewer agent),
  authentic-design guidance to avoid generic/AI-generated UI (`docs/design/authentic-design.md`
  + UI DoD), a learnings log (`docs/engineering/learnings.md`) with a "capture learnings" DoD
  step, a consolidated notification system doc (`docs/architecture/notifications.md`), and
  notification/event-driven testing added to the testing strategy.
- Design system (`docs/design/`): design principles, brand & colour system (navy/gold tokens
  sampled from the logo and WCAG-AA contrast-verified, with light/dark and the gold-on-white
  rule), typography, layout/spacing/grid, responsive & dashboard rules (tables→cards on mobile),
  component guidelines, accessibility (WCAG 2.1 AA) standards, UX-by-user-type, and a design
  process with a UI Definition of Done. Recorded in ADR-0006. Brand asset `public/logo.jpeg` tracked.
- Engineering governance suite: architecture docs (C4), Architecture Decision Records,
  SDLC, Git workflow, coding standards, code review checklist, testing strategy,
  Definition of Ready/Done, roadmap, and in-repo task board.
- Engineering Handbook (`docs/HANDBOOK.md`): a plain-language, junior-friendly guide to the
  whole setup and the practices behind it.
- Client change-management process (`docs/project/change-management.md`) with a Change
  Request register and template for safely integrating client-requested changes.
- Solo-engineer guidance in CONTRIBUTING.
- Claude Code project configuration (`.claude/`): operating rules in AGENTS.md;
  slash commands (`/cr`, `/adr`, `/task`, `/start-task`, `/ship`); a tuned
  `code-reviewer` subagent; guardrail hooks (block commits on `main`, lint edited
  files); and a safe-command permission allow-list.
- Root project docs: README, CONTRIBUTING, SECURITY, and this CHANGELOG; `.env.example`.
- GitHub templates: pull request template, issue templates, CODEOWNERS.

<!--
Release template — copy when cutting a version:

## [X.Y.Z] - YYYY-MM-DD
### Added        (new features)
### Changed      (changes in existing functionality)
### Deprecated   (soon-to-be removed features)
### Removed      (now removed features)
### Fixed        (bug fixes)
### Security     (vulnerability fixes)
-->
