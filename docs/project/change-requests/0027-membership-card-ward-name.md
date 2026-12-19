# CR-0027: Membership card prints the ward name, not a system-assigned number

- **Status:** In Progress <!-- Captured | Assessed | Planned | In Progress | Shipped | Rejected | Deferred -->
- **Requested by:** Engineer, from a defect found in testing; client confirmed 2026-12-18
- **Date requested:** 2026-12-17
- **Channel:** Internal testing
- **Related:** CR-0009 §3.5 (revisits), T-048, migration `0027_ward_numbers.sql`

## 1. What was reported

While testing registration, the engineer selected a ward named **"Ward 12 …"** and the
downloaded membership card printed **"WARD: 4"**.

This is not a rendering bug. The card prints `wards.ward_number`, which is **not** the ward's
name or any official code. Migration 0027 assigned it on the client's direction (CR-0009 §3.5)
by sorting each LGA's wards alphabetically and numbering them 1, 2, 3… So "Ward 12 SW9 (II)" in
Ibadan South-West is fourth alphabetically in its LGA and prints as 4.

Measured against the live database on 2026-12-17:

| | Count |
|---|---|
| Wards in total | 8,797 |
| Wards whose name starts "Ward N" | 23 |
| Of those, where the card prints a different number from the one in the name | **21** |

For the other ~8,770 wards the printed number is something no member can recognise: "Ake III"
prints as "4", "Itoko" as "12".

## 2. Why: the underlying need

The card is something members **show as identification**. A field on it must agree with what
the member chose and with what they or a checker would expect to see. A number the member did
not choose and cannot check makes the card look wrong. Worse, if it contradicts a number in the
ward's own name, people may stop trusting the rest of the card.

CR-0009 §3.5 predicted this when it recommended against option 3 ("a number we invented that
matches no INEC document"). The client chose a number because their sample card read
"WARD: 12". That sample assumed ward numbers exist, and our data has none.

## 3. Impact analysis

- **Surfaces/flows affected:** the membership card only (`lib/membership-card.ts`,
  `app/app/members/[id]/card/route.ts`), downloaded by the member and by anyone above them
  who can open their record. The org-structure preview page (`app/think-winners/organization`)
  explains the ward number and its sample data needs updating. All roles see the same card.
- **Data/schema impact:** **none.** The ward name already exists. `wards.ward_number` stays as
  it is: unused by the card, still NOT NULL and kept current by its trigger. Dropping it is a
  separate clean-up, done later as the "contract" step and only once nothing reads it.
- **Breaking change?** Cards that members already downloaded show a number, and new downloads
  will show a name. Cards are rendered on each download, so nothing stored needs migrating. A
  member with an old file who downloads again gets the name. That is the fix, not a regression.
- **Layout risk: real, and the current fitting does NOT handle it.** Measured on 2026-12-17
  by rendering the card with the worst real ward names:

  | Ward name length | Wards | What `fitText` does today |
  |---|---|---|
  | up to 21 chars | 8,549 | full size (62px) |
  | 22 to 30 | 188 | shrinks to roughly 45px, fine |
  | 31 to 56 | 59 | shrinks toward 24px, too small to read on a printed card |
  | over 56 | 1 | 24px **and** truncated mid-word ("…Ogugu Igbos…") |

  Two defects, both confirmed by rendering:
  1. **Capitals overflow the card.** `fitText` estimates width as 0.5 × font size per
     character. Bold capitals are about 0.7, so a long name in capitals is judged to fit
     when it doesn't. "OSSAH/PALM/OGUTA/JOS - URBAN II PRIMARY UMUAHIA NORTH" runs off the right
     edge. 457 ward names are in capitals. This affects **every row**, not just WARD: a member
     whose full name was typed in capitals has the same exposure on the NAME line today.
  2. **Long names collapse to an unreadable size.** The WARD row has one line, while the artwork
     has about 145px of empty space beneath it (y 770 to about 915, above the code strip).

  Required handling, in order:
  - Estimate width per character (capitals, lowercase, narrow characters like `I l / .`, and
    spaces) instead of one flat ratio, so "fits" is true. Shared by all rows, which fixes the
    NAME-line exposure too.
  - WARD may **wrap onto a second line** in the space below, breaking at a space, `/` or `-`,
    with a legible floor (about 40px) instead of shrinking one line to 24px. Two lines at 40px
    hold about 60 characters, which covers every ward in the data, including the 58-character one.
  - Truncation (with "…" at a word boundary) remains the last-resort guarantee for names longer
    than anything in the data today (wards can be added by admins, CR-0023).
  - The value may overlap the faded watermark (x about 1375 to 1800). It stays readable because
    the text is dark over a pale mark, as the L.G row already does. Keep that in the visual check.
- **Invariants at risk:** none. Membership numbers, registration uniqueness and role scoping
  are untouched. The card route's RLS-scoped read is unchanged.
- **Conflicts with spec or another CR?** **Yes. It reverses the client's 2026-07-29 answer in
  CR-0009 §3.5** ("number"), so the client must confirm before it ships (§4).
- **Size:** small to medium (field change, plus a better width estimate and two-line wrapping
  in the card renderer, with tests and a visual check).

## 4. Decision

- **Proceed. Client confirmed 2026-12-18.** Recommend option 1 from CR-0009 §3.5: print the
  ward name. Alternatives considered:
  - *Read the number out of the name when it has one, otherwise use the ordinal.* Rejected:
    it fixes 21 wards and leaves about 8,770 printing an invented number, so the card would
    mix two kinds of value in one field.
  - *Import INEC's official ward codes* (CR-0009 option 2). This is the only way to get a
    genuine number, but it is a data-import project on the scale of T-031. Offer it to the
    client as a separate CR if they still want a number.
- **Question for the client:** "The card can't show a real ward number because the ward list has
  none. The number it prints now is one we generated, and for wards like 'Ward 12 …' it
  contradicts the name. We recommend printing the ward name instead. OK to switch?"
- **Needs an ADR?** No. It changes no structure, and the CR-0009 decision record is enough.

## 4a. Design review (2026-12-18)

Two builds were rejected on sight by the engineer before the layout below was accepted:

1. Each row sized on its own, the ward hung below its label: the wrapped ward was far smaller than
   its neighbours, crowded the watermark text, and broke "URBAN / II".
2. The same, with a long NAME shrunk to fit: "Adebayo Oluwaseun Ogunleye" came out at ~34px beside
   62px rows, sitting on the label's baseline so it looked low, with every value starting at a
   different x.

Options rendered on real data and compared (values at 62px vs 50px; values after their own label
vs one shared column). **Accepted layout:**

- **One value size per card, 50px**, a step below the 62px labels. Rows never shrink on their own;
  a value that doesn't fit **wraps** onto balanced lines (up to three). Only if a value can't fit
  even then does the card's one size come down, for every row together.
- **Every value centred on its label's capitals**, not hung from its baseline.
- **One shared value column** just clear of the widest label (GENDER:), replacing the
  start-after-own-label layout of the client's filled sample. Cost accepted: a wider gap after
  "L.G:".
- **Known limitation: the gap after "L.G:" is ~265px** against 40-150px for the other labels.
  The labels are baked into the client's artwork ("L.G:" ends at x=898, "GENDER:" at x=1105), and
  a shared column must clear the widest, so the shortest label always gets the widest gap. Shipped
  as is (engineer's decision, 2026-12-18); the fix is T-114.
- **Each row only uses the space its neighbours leave**; a wrapped ward stays 10px clear of the
  watermark text. Breaks prefer the value's own separators, never split a numeral from its word,
  and avoid stray short lines.

Measured on real data: 906 of 909 members' cards set at 50px (3 at 44-49px), 501 names on two
lines, nothing truncated; 8,779 of 8,797 wards give a 50px card, the rest 41-49px. Enforced by
tests: one size per card, centred within 1.5px, one shared column, no row touching the next, every
line inside the card edge.

## 5. Plan

Tasks on the [task board](../task-board.md):


- [x] **T-111**: Card WARD line prints `wards.name` (CardData `wardName: string`), updating
  the card route and the organization-page preview and copy.
- [x] **T-113**: Card text fitting that holds for real data. Per-character width estimate
  (shared by every row), two-line wrap for WARD with a ~40px floor, word-boundary truncation as
  the last resort. Unit tests use the longest real names as fixtures: the 58-char mixed-case,
  the 53-char capitals, a 21-char capitals worst case, and a capitals full NAME. Each must
  stay inside the card's right edge. Visual check of rendered cards before sign-off. Ships with
  or before T-111, never after: T-111 alone would put overflowing text on cards.
  _Done together with T-111 on `feat/cr-0027-card-ward-name`. As built after the design review
  (§4a): one value size per card, shared column, values centred and wrapped rather than shrunk. Checked in Chrome against all 8,797 ward and 774 LGA names: none
  renders wider than estimated._
- [ ] **T-114** *(blocked on the client)*: Request the membership card blank **without the
  labels printed on it**. We then draw NAME/GENDER/STATE/L.G/WARD ourselves, right-aligned so the
  colons line up, with every value one equal gap after them. Removes the wide L.G gap and stops
  label positions being measured off the image.
- [ ] **T-112** *(later, contract step)*: Once T-111 has shipped and nothing reads
  `wards.ward_number`, decide whether to drop the column and its `wards_assign_number` trigger
  (also referenced by the CR-0023 self-service ward add). Optional; it costs nothing to keep.

## 6. Rollback plan

Revert the T-111 commit. `ward_number` is untouched, so the previous card comes back with no
data work.

## 7. Outcome

- **Shipped in:** —
- **Client confirmed:** yes, 2026-12-18
