import { ROLE_ORDER, ROLE_RANK, type Role } from "@/lib/roles";

export type { Role };
export type GeoLevel = "state" | "lga" | "ward" | "polling_unit" | null;

// The rank table and the role order come from lib/roles.ts (review F7 item 5).
export { ROLE_RANK, ROLE_ORDER } from "@/lib/roles";

// Roles `changeRole` may move someone into (T-046). The unscoped tiers above a
// State Coordinator (super, partner, national admin) are appointed by
// provisioning, never by promoting an existing account, so a picker built from
// `manageableRoles` must be narrowed by this or it offers choices the action
// refuses. One list, read by the action's schema and by every picker.
export const CHANGEABLE_ROLES = [
  "state_admin",
  "lg_admin",
  "ward_admin",
  "unit_coordinator",
  "leader",
  "member",
] as const satisfies readonly Role[];

export function isChangeableRole(role: Role): role is (typeof CHANGEABLE_ROLES)[number] {
  return (CHANGEABLE_ROLES as readonly Role[]).includes(role);
}

// How deep a geographic path a role needs. A leader sits at a polling unit, the
// same as their coordinator.
export const ROLE_LEVEL: Record<Role, GeoLevel> = {
  super_admin: null,
  partner_admin: null,
  national_admin: null,
  state_admin: "state",
  lg_admin: "lga",
  ward_admin: "ward",
  unit_coordinator: "polling_unit",
  leader: "polling_unit",
  member: "polling_unit",
};

// Who a caller may provision: EVERY role that ranks strictly below them.
//
// This is a restatement of `profiles_insert`, not an extension of it. That policy
// has always required only two things (rank strictly below the caller, and a
// geographic path inside the caller's scope), so the database already permitted a
// ward admin to create a leader. The old `NEXT_TIER` table pinned each admin to
// exactly one role below them, which was application code contradicting the
// database, the same defect CR-0007 §4a corrected for the national admin.
//
// CR-0009 §3.2: the client asked for "any admin above leader should be able to
// register anyone to be a leader". Generalising to "everything below you" answers
// that and deletes the national-admin special case, which becomes an instance of
// the general rule rather than a branch: they rank 1, so everything is below them.
//
// The caller's own scope still constrains WHERE, and it is enforced in the
// database. This function only decides WHAT the role picker offers.
//
// `member` is absent on purpose: member records are created through registration
// (`members`), not by provisioning a profile.
// Peer special-case (CR-0015): a super_admin may also provision another super_admin
// (rank 0, so not "strictly below" itself). No lower tier can target a super_admin.
export function allowedTargets(role: Role): { role: Role; level: GeoLevel }[] {
  return ROLE_ORDER.filter(
    (r) =>
      r !== "member" &&
      (ROLE_RANK[r] > ROLE_RANK[role] || (role === "super_admin" && r === "super_admin")),
  ).map((r) => ({ role: r, level: ROLE_LEVEL[r] }));
}

/**
 * What Give app access offers. A partner's admin is left out: they need an
 * organisation, so they are created with it, under Partners.
 */
export function provisionableRoles(role: Role): Role[] {
  return allowedTargets(role)
    .map((t) => t.role)
    .filter((r) => r !== "partner_admin");
}

// Which roles a caller may see and manage on the Team page. Same rule as
// provisioning: everything below you.
export function manageableRoles(role: Role): Role[] {
  return allowedTargets(role).map((t) => t.role);
}

export const LEVEL_LABEL: Record<Exclude<GeoLevel, null>, string> = {
  state: "State",
  lga: "LGA",
  ward: "Ward",
  polling_unit: "Polling unit",
};


/** Said before a State Coordinator leaves the post: the database closes a state
 *  that has none left (0031). */
export function leavingNote(role: Role | null, state?: string | null): string | undefined {
  if (role !== "state_admin") return undefined;
  return `If they are the only State Coordinator for ${state ?? "their state"}, no one can register there until it has one again.`;
}

export type PlaceLevel = Exclude<GeoLevel, null>;
export const PLACE_ORDER: PlaceLevel[] = ["state", "lga", "ward", "polling_unit"];
const SCOPE_COLUMNS = ["state_id", "lga_id", "ward_id", "polling_unit_id"] as const;
export type ScopeColumn = (typeof SCOPE_COLUMNS)[number];
export type Scope = Record<ScopeColumn, string | null>;

/** Where each level of an area is kept, and the column of the level above it. */
export const PLACE = {
  state: { column: "state_id", table: "states", above: null },
  lga: { column: "lga_id", table: "lgas", above: "state_id" },
  ward: { column: "ward_id", table: "wards", above: "lga_id" },
  polling_unit: { column: "polling_unit_id", table: "polling_units", above: "ward_id" },
} as const satisfies Record<PlaceLevel, { column: ScopeColumn; table: string; above: ScopeColumn | null }>;

/**
 * The places a role needs that this person's record lacks, widest first. Moving
 * an LGA Coordinator to leader needs a ward and a polling unit. A member needs
 * none: their area comes from their own membership.
 */
export function missingLevels(role: Role, has: Scope): PlaceLevel[] {
  const level = ROLE_LEVEL[role];
  if (role === "member" || level === null) return [];
  return PLACE_ORDER.slice(0, PLACE_ORDER.indexOf(level) + 1).filter((l) => !has[PLACE[l].column]);
}

// Which scope columns must be null for a role at this level. Mirrors
// `profiles_scope_matches_role` (0040) exactly: a role only keeps the columns
// up to its own depth, everything deeper must be null. Used before writing a
// role change, so a profile carrying deeper scope than its new role allows
// (e.g. a ward_admin's `ward_id`, promoted to lg_admin) doesn't trip the check.
export function scopeColumnsToClear(level: GeoLevel): ScopeColumn[] {
  const depth = level === null ? -1 : PLACE_ORDER.indexOf(level);
  return SCOPE_COLUMNS.filter((_, i) => i > depth);
}
