// Find a person from the header (dashboard redesign). Pure pieces, shared by the
// route handler and the search box. Name and membership number only, the same
// rule as the roster: NIN, VIN, email and phone are never searchable here
// (security-model.md; identifier lookup is CR-0032).
import { buildSearchOr, sanitizeQuery } from "@/lib/admin-list";
import { MEMBER_SEARCH_COLUMNS } from "@/lib/members-filter";
import type { MemberStatus } from "@/components/ui/status-pill";

/** One letter matches most of the country, so searching starts at two. */
export const PERSON_SEARCH_MIN = 2;
export const VOTER_RESULTS = 5;
export const TEAM_RESULTS = 3;

export type VoterResult = {
  id: string;
  name: string;
  number: string;
  place: string;
  status: MemberStatus;
};
export type TeamResult = { id: string; name: string; detail: string; href: string };
export type PersonResults = { voters: VoterResult[]; team: TeamResult[] };

/** The cleaned query, or null when there is not enough to search for. */
export function personQuery(raw: unknown): string | null {
  const q = sanitizeQuery(typeof raw === "string" ? raw : "");
  return q.length >= PERSON_SEARCH_MIN ? q : null;
}

export const voterSearchOr = (q: string) => buildSearchOr(q, MEMBER_SEARCH_COLUMNS);
export const teamSearchOr = (q: string) => buildSearchOr(q, ["full_name"]);

/** "Oregun, Ikeja, Lagos", smallest place first, skipping what is not on record. */
export function placeLine(...names: (string | null | undefined)[]): string {
  return names.filter(Boolean).join(", ");
}

/** Split a name around the part that matched, so the box can mark it. */
export function splitMatch(text: string, query: string): [string, string, string] {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  return at < 0 ? [text, "", ""] : [text.slice(0, at), text.slice(at, at + query.length), text.slice(at + query.length)];
}

/** The full list, filtered by the same words. */
export const everyoneHref = (q: string) => `/app/members?${new URLSearchParams({ q })}`;
