// Voter Identification Number handling (CR-0009 §3.1, ADR-0015).
//
// The client's rules, in order: strip spaces and punctuation, uppercase, cap at
// the max length, then validate.
//
// LENGTH: INEC cards are inconsistent — most VINs are 19 alphanumeric characters,
// but some real cards carry 18. Both are accepted (every VIN already stored is 19,
// so widening to 18–19 rejects nothing). The DB `voter_ids_format` check mirrors
// this range; keep the two in step.
//
// The important part is WHERE this runs. Sanitising only in the browser would let
// the same card be stored as "90F5B05EEB..." and "90F5B-05EEB...", two distinct
// rows, and `voter_ids.vin` being a primary key would guarantee nothing. So this
// module is the single gate every VIN passes through server-side, and the field
// only mirrors it for a decent typing experience.

/** The shorter VIN some INEC cards carry. */
export const VIN_MIN_LENGTH = 18;
/** The standard VIN length, and the cap the field enforces while typing. */
export const VIN_MAX_LENGTH = 19;
/** Back-compat alias; the max is what the input counts up to. */
export const VIN_LENGTH = VIN_MAX_LENGTH;

const VIN_PATTERN = new RegExp(`^[0-9A-Z]{${VIN_MIN_LENGTH},${VIN_MAX_LENGTH}}$`);

/**
 * Strip everything that is not a letter or digit, uppercase, and cap at the max.
 *
 * The cap is applied to the SANITISED value, never the raw one: a `maxlength` on
 * the raw input truncates "90F5B-05EEB-..." mid-entry, silently costing the user
 * real characters.
 */
export function sanitizeVin(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .slice(0, VIN_MAX_LENGTH);
}

export function isValidVin(sanitized: string): boolean {
  return VIN_PATTERN.test(sanitized);
}

/** Sanitise and validate in one step. `null` means "not a usable VIN". */
export function normalizeVin(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const clean = sanitizeVin(raw);
  return isValidVin(clean) ? clean : null;
}

export const VIN_HINT = `${VIN_MIN_LENGTH} or ${VIN_MAX_LENGTH} characters from your voter's card. Spaces and dashes are ignored.`;
export const VIN_INVALID = `Enter the ${VIN_MIN_LENGTH}- or ${VIN_MAX_LENGTH}-character number from the voter's card.`;
