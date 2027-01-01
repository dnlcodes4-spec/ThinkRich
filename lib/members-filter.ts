// The roster's filter set, shared by the Registered-voters page and the CSV
// export (CR-0028 / CR-0029) so the two can never drift: an export always returns
// exactly the rows the page is showing for the same URL. Pure and server-safe;
// it only ever narrows a query, and authorization stays in the database (RLS).

import {
  sanitizeQuery,
  buildSearchOr,
  resolveGeoFilter,
  parseMemberStatus,
  type GeoFilter,
  type MemberStatusFilter,
} from "@/lib/admin-list";
import { counted, number } from "@/lib/home";

// Name + membership number only. The filter bar is a GET form, so `q` reaches
// URLs and logs; government IDs (NIN/VIN) and contact details (email/phone) must
// never travel there (security-model.md). Identifier lookup lives in CR-0032.
export const MEMBER_SEARCH_COLUMNS = ["full_name", "membership_number"] as const;

export type MemberListFilters = {
  q: string;
  geo: GeoFilter;
  status?: MemberStatusFilter;
  /** Voters who need an email before they can have a login. Staff who already
   *  sign in may have none on their membership, and are left out. */
  noEmailOnly: boolean;
  /** Voters with no app login yet, whether or not they have an email. */
  noLoginOnly: boolean;
};

export type MemberListSearchParams = {
  q?: string;
  filter?: string;
  status?: string;
  state?: string;
  lga?: string;
  ward?: string;
  pu?: string;
};

export function parseMemberListFilters(
  sp: MemberListSearchParams,
  locked: GeoFilter,
): MemberListFilters {
  return {
    q: sanitizeQuery(sp.q),
    geo: resolveGeoFilter(locked, {
      state_id: sp.state,
      lga_id: sp.lga,
      ward_id: sp.ward,
      polling_unit_id: sp.pu,
    }),
    status: parseMemberStatus(sp.status),
    noEmailOnly: sp.filter === "no-email",
    noLoginOnly: sp.filter === "no-login",
  };
}

// Apply the filters to a members query builder (list, count, or export select).
// The PostgREST builder's methods return intersecting generic types that are not
// worth threading through a shared helper, so the body is loosely typed while the
// call sites stay strict via the pass-through generic.
/* eslint-disable @typescript-eslint/no-explicit-any */
export function applyMemberListFilters<T>(query: T, f: MemberListFilters): T {
  let q = query as any;
  const or = buildSearchOr(f.q, MEMBER_SEARCH_COLUMNS);
  if (or) q = q.or(or);
  if (f.geo.state_id) q = q.eq("state_id", f.geo.state_id);
  if (f.geo.lga_id) q = q.eq("lga_id", f.geo.lga_id);
  if (f.geo.ward_id) q = q.eq("ward_id", f.geo.ward_id);
  if (f.geo.polling_unit_id) q = q.eq("polling_unit_id", f.geo.polling_unit_id);
  if (f.status) q = q.eq("status", f.status);
  // Removed rows are left out: erasing them blanks the email, which is not a gap
  // anyone can fill.
  if (f.noEmailOnly) q = q.is("email", null).is("user_id", null).neq("status", "deleted");
  else if (f.noLoginOnly) q = q.is("user_id", null).neq("status", "deleted");
  return q as T;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/**
 * How many filters are on. The caller's own area is not one of them: it is
 * always there, and nobody chose it.
 */
export function activeMemberFilters(f: MemberListFilters, locked: GeoFilter): number {
  const levels = ["state_id", "lga_id", "ward_id", "polling_unit_id"] as const;
  return [
    f.q,
    f.status,
    f.noEmailOnly || f.noLoginOnly,
    ...levels.map((level) => f.geo[level] && !locked[level]),
  ].filter(Boolean).length;
}

export type RosterCounts = { active: number; paused: number; removed: number };

/** "4,211 records: 4,102 active, 71 paused, 38 removed." */
export function rosterLine({ active, paused, removed }: RosterCounts, noun: string, place?: string): string {
  const all = active + paused + removed;
  const people = counted(all, noun, `${noun}s`);
  const split = [
    `${number(active)} active`,
    paused ? `${number(paused)} paused` : "",
    removed ? `${number(removed)} removed` : "",
  ]
    .filter(Boolean)
    .join(", ");
  if (all === 0) return place ? `No ${noun}s in ${place} yet.` : `No ${noun}s yet.`;
  // Someone who was removed is a record, no longer a voter.
  if (removed) return `${counted(all, "record", "records")}: ${split}.`;
  return place ? `${people} in ${place}. ${split}.` : `${people}: ${split}.`;
}
