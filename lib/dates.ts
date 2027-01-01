// Dates as people here read them. The time zone is fixed: the server runs in
// UTC, and someone registered at half past midnight in Lagos would otherwise
// show the day before.
const ZONE = "Africa/Lagos";

/** "31 Dec 2026" */
export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: ZONE });
}

/** "31 Dec", for narrow rows where the newest are always recent. */
export function dayMonth(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: ZONE });
}

/** The moment `days` ago, for "joined in the last 30 days". */
export function daysAgo(days: number, now: number = Date.now()): string {
  return new Date(now - days * 24 * 60 * 60 * 1000).toISOString();
}
