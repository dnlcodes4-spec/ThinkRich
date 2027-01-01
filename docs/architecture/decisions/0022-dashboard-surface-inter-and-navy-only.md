# ADR-0022: Dashboard surface: Inter and navy only

- **Status:** Accepted
- **Date:** 2027-01-01
- **Deciders:** Owner / engineer
- **Supersedes:** [ADR-0009](0009-type-system.md) for `/app/*` and `/login` only. Public pages keep it.
- **Relates to:** [dashboard-shell-redesign.md](../../design/dashboard-shell-redesign.md), CR-0034, ADR-0008

## Context

The dashboard redesign (CR-0034) was approved in mockups before any code. Two approved choices go against
earlier decisions. The owner found serif titles hard to read in a working tool and asked for Inter, which
ADR-0009 turned down as a default-looking choice. And gold had several unrelated jobs in the interface,
with the dark gold close to the orange "Paused" label.

## Decision

`/app/*` and `/login` carry `data-surface="dashboard"`. That block in `app/globals.css`:

- points the sans, display and mono font variables at Inter, so existing pages change without edits;
- uses navy shades for the accent, links and focus ring. Gold stays in the logo and the member card number;
- sets a 1.125 type scale with 13px as the smallest text.

Inter is self-hosted (`app/fonts/inter/`, OFL) in two files. The extra file carries the letters in Yoruba,
Igbo and Hausa names and the naira sign, and loads only when a page needs it.

## Options considered

1. **A surface attribute over the existing tokens (chosen).** Public pages cannot be affected, and inner
   pages move to the new look one wave at a time.
2. **Change the tokens everywhere.** Simpler, but restyles the public pages, which the owner did not ask for.
3. **Keep Hanken Grotesk, drop only the serif.** One less font, but not what was approved.

## Consequences

- The app now has a typeface that the public pages do not, so someone moving from one to the other loads
  another font. The root layout also still preloads the public fonts on dashboard pages. Splitting that is T-147.
- Lowercase hooked b and d (ɓ, ɗ) are not in the files and show in the fallback font.
- The `navy-*` steps are not renumbered yet. The approved scale moves the brand navy from 700 to 900, and
  public pages use those names, so it is a change of its own (T-145).
