# CR-0034: Redesign of the whole dashboard

- **Status:** In progress
- **Requested by:** Owner / engineer
- **Date requested:** 2027-01-01
- **Channel:** message
- **Related:** CR-0008, CR-0012, CR-0028, CR-0032, ADR-0022
- **Priority:** P1

## 1. What was asked for

"We are completely redesigning the UI of the entire dashboard but first starting with the shell."

## 2. Why: the underlying need

The dashboard is inconsistent and hard to get around. The super admin menu is one list of 17 destinations.

## 3. Impact analysis

- **Surfaces affected:** every `/app/*` page and `/login`, for every role. Public pages are not.
- **Data/schema impact:** none for the shell. Later waves need a migration for new people by LGA in 30 days.
- **Breaking change?** No. Every role keeps the destinations it has today.
- **Invariants at risk:** person search (`/app/find`) reads people. It runs as the caller, so RLS decides who
  is found, and it searches name and membership number only.
- **Size:** large, so it ships in waves.

## 4. Decision

Proceed. All screens were approved in the design artifact on 2027-01-01. Details and decisions are in
[dashboard-shell-redesign.md](../../design/dashboard-shell-redesign.md). **Needs an ADR?** Yes: ADR-0022.

**Open with the client:** whether paused memberships should be deleted after 30 days. The owner will ask. Deletion
does not change until they answer.

## 5. Plan

- [x] T-142: shell, person search, phone More page, sign-in page (approved by the owner, 2027-01-01)
- [x] T-143: shared parts and pop-ups (labels, form fields, one modal style, offline, failed and not-found pages). (approved by the owner, 2027-01-01)
- [x] T-144: homes (approved by the owner, 2027-01-01), voters list and voter page (approved by the owner, 2027-01-01), requests (approved by the owner, 2027-01-01), team (approved by the owner, 2027-01-01), and app access on one page (approved by the owner, 2027-01-01)
- [ ] T-145: statistics, with the navy renumbering and the 30-day migration (the map moved to T-144)
- [ ] T-146: account, member, national and partner screens
- [ ] T-147: stop preloading the public fonts on dashboard pages

## 6. Rollback plan

Revert the PR for the wave. No data changes in the shell.

## 7. Outcome

- **Shipped in:** not yet
