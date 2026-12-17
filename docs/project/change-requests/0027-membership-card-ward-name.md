# CR-0027: Membership card prints the ward name, not a system-assigned number

- **Status:** Captured <!-- Captured | Assessed | Planned | In Progress | Shipped | Rejected | Deferred -->
- **Requested by:** Engineer, from a defect found in testing (client to confirm, see §4)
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

- **Proceed, pending client confirmation.** Recommend option 1 from CR-0009 §3.5: print the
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

## 5. Plan

Tasks on the [task board](../task-board.md):


- [ ] **T-111**: Card WARD line prints `wards.name` (CardData `wardName: string`), updating
  the card route and the organization-page preview and copy.
- [ ] **T-113**: Card text fitting that holds for real data. Per-character width estimate
  (shared by every row), two-line wrap for WARD with a ~40px floor, word-boundary truncation as
  the last resort. Unit tests use the longest real names as fixtures: the 58-char mixed-case,
  the 53-char capitals, a 21-char capitals worst case, and a capitals full NAME. Each must
  stay inside the card's right edge. Visual check of rendered cards before sign-off. Ships with
  or before T-111, never after: T-111 alone would put overflowing text on cards.
- [ ] **T-112** *(later, contract step)*: Once T-111 has shipped and nothing reads
  `wards.ward_number`, decide whether to drop the column and its `wards_assign_number` trigger
  (also referenced by the CR-0023 self-service ward add). Optional; it costs nothing to keep.

## 6. Rollback plan

Revert the T-111 commit. `ward_number` is untouched, so the previous card comes back with no
data work.

## 7. Outcome

- **Shipped in:** —
- **Client confirmed:** —
