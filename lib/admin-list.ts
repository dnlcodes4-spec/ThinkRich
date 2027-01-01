// Shared primitives for the admin list surfaces (CR-0028): roster, team, and the
// correction queue. These are pure and server-safe so they can be unit-tested and
// reused; the pages wire them onto their own RLS-scoped PostgREST queries.
//
// Everything here only *narrows* a query. Authorization stays in the database:
// every page runs under the caller's own client (never the service role), and a
// filter can never widen what RLS already permits.

/** Rows per page across the admin lists. One more than this is fetched to detect a next page. */
export const PAGE_SIZE = 50;

/**
 * Strip characters that would break the PostgREST `or()` / `ilike` filter syntax,
 * and cap length. Mirrors the sanitising the roster already did inline, promoted
 * here so every surface treats search input the same way.
 */
export function sanitizeQuery(raw: string | undefined | null): string {
  return (raw ?? "").replace(/[,()*%\\]/g, "").trim().slice(0, 60);
}

/**
 * Build the value for a PostgREST `.or(...)` across the given columns for a case-
 * insensitive contains search. Returns null when the query is empty (no filter).
 * Columns are fixed, caller-chosen identifiers, never user input.
 */
export function buildSearchOr(query: string, columns: readonly string[]): string | null {
  const q = sanitizeQuery(query);
  if (!q || columns.length === 0) return null;
  return columns.map((c) => `${c}.ilike.%${q}%`).join(",");
}

/**
 * Over-fetch by one to know whether another page exists. Given the rows returned
 * for a `limit(PAGE_SIZE + 1)` query, return just the page plus whether there is more.
 */
export function takePage<T>(rows: T[], pageSize = PAGE_SIZE): { page: T[]; hasMore: boolean } {
  const hasMore = rows.length > pageSize;
  return { page: hasMore ? rows.slice(0, pageSize) : rows, hasMore };
}

export type GeoFilter = {
  state_id?: string;
  lga_id?: string;
  ward_id?: string;
  polling_unit_id?: string;
};

/**
 * Resolve the geographic filter actually applied, honouring the caller's own
 * locked scope. A locked level always wins (a state admin can never filter
 * outside their state); below the lock, the chosen value from the URL is used,
 * and only if its parent is set (you cannot pick an LGA without a state).
 */
export function resolveGeoFilter(locked: GeoFilter, chosen: GeoFilter): GeoFilter {
  const state_id = locked.state_id ?? chosen.state_id ?? undefined;
  const lga_id = locked.lga_id ?? (state_id ? chosen.lga_id : undefined) ?? undefined;
  const ward_id = locked.ward_id ?? (lga_id ? chosen.ward_id : undefined) ?? undefined;
  const polling_unit_id =
    locked.polling_unit_id ?? (ward_id ? chosen.polling_unit_id : undefined) ?? undefined;
  return { state_id, lga_id, ward_id, polling_unit_id };
}

/** Member lifecycle statuses that are valid as a roster filter. */
export const MEMBER_STATUSES = ["active", "frozen", "deleted"] as const;
export type MemberStatusFilter = (typeof MEMBER_STATUSES)[number];

export function parseMemberStatus(raw: string | undefined): MemberStatusFilter | undefined {
  return (MEMBER_STATUSES as readonly string[]).includes(raw ?? "")
    ? (raw as MemberStatusFilter)
    : undefined;
}

/** Correction-request statuses that are valid as a queue filter. */
export const CORRECTION_STATUSES = ["pending", "approved", "rejected"] as const;
export type CorrectionStatusFilter = (typeof CORRECTION_STATUSES)[number];

/** The list opens on what is waiting. "any" is every request. */
export function parseCorrectionStatus(raw: string | undefined): CorrectionStatusFilter | "any" {
  if (raw === "any") return "any";
  return CORRECTION_STATUSES.find((s) => s === raw) ?? "pending";
}

/**
 * Compose the querystring for a filter/pagination link, dropping empty values so
 * URLs stay clean and a "Clear" is simply the base path. Values are strings only.
 */
export function buildQuery(params: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") out[k] = v;
  }
  return out;
}
