# CR-0035: Delete an account that still has voters

- **Status:** In progress
- **Requested by:** Owner / engineer
- **Date requested:** 2027-01-01
- **Channel:** message
- **Related:** CR-0009 (T-049), CR-0034, ADR-0020, migration 0072
- **Priority:** P1

## 1. What was asked for

"Leader with voters should be able to [be] deleted but let a warning pop up come up first." Approved in the same
message: an approved email correction also changes the sign-in email, and a leader's own membership does not count
towards their first ten.

## 2. Why: the underlying need

An account that registered anyone could never be deleted. The app said to move the voters first, and nothing could
move them (CR-0009 planned it, it was not built). Staff who filled in their own membership were stuck the same way.

## 3. Impact analysis

- **Surfaces affected:** Team, correction requests, the correction form, leader home, register page.
- **Data/schema impact:** one new function, `hand_over_voters` (0072). No table changes.
- **Breaking change?** No. **The migration must be live before the app release**, or the last step fails with
  "Could not move their voters" and nothing is deleted.
- **Invariants at risk:** scope and partner isolation. The function checks the caller's role and area, and that the
  person receiving the voters is active, in the caller's area and in the same organisation.
- **Size:** small.

## 4. Decision

Proceed. No ADR: it follows ADR-0020.

- Voters are never deleted with the account. The warning asks who looks after them next, with nobody chosen for you,
  because nothing in the app can move them back.
- A leader sees everyone registered under them, wherever they live. So when some voters live outside the area of the
  person deleting, only that person can take them, or someone more senior can. Otherwise a coordinator could show a
  leader people the coordinator may not see.
- The voters move first, then the account is deleted. If the second step fails, the message says the voters moved.
- Someone who set up or reviewed a partner organisation cannot be deleted, because that record keeps their name. This
  is said before anything moves.
- The new sign-in email is read from the request, which only the account's owner can write. Never from the
  membership, whose email staff can edit: that would let one of them take the account over.

**Known limit:** the database refuses any change to an old voter without a voter's card number (0024). One such voter
stops the hand-over, and the message says so. Counted on the live database, 2027-01-01: none.

## 5. Plan

- [ ] Delete an account with voters, sign-in email, first ten (screens approved by the owner 2027-01-01, in review)
- [ ] T-148: move voters without deleting anyone, and before a role change
