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
- **Layout risk:** ward names are much longer than a number. The longest are around 30–40
  characters, e.g. "Sodeke/Sale-Ijeun II" or "SI, (Lekki I)". The WARD row already goes
  through `fitText` (shrinks, then cuts off with "…" at the minimum size), the same as NAME and
  L.G. The longest real ward names must be checked visually so none gets cut off.
- **Invariants at risk:** none. Membership numbers, registration uniqueness and role scoping
  are untouched. The card route's RLS-scoped read is unchanged.
- **Conflicts with spec or another CR?** **Yes. It reverses the client's 2026-07-29 answer in
  CR-0009 §3.5** ("number"), so the client must confirm before it ships (§4).
- **Size:** small (one field changed in the card data, tests, a visual check of long names, docs).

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
  `membership-card.test.ts`, the card route, and the organization-page preview and copy.
  Visual check with the longest real ward names, light background card, both download paths.
- [ ] **T-112** *(later, contract step)*: Once T-111 has shipped and nothing reads
  `wards.ward_number`, decide whether to drop the column and its `wards_assign_number` trigger
  (also referenced by the CR-0023 self-service ward add). Optional; it costs nothing to keep.

## 6. Rollback plan

Revert the T-111 commit. `ward_number` is untouched, so the previous card comes back with no
data work.

## 7. Outcome

- **Shipped in:** —
- **Client confirmed:** —
