// The role hierarchy, once (review F7 item 5). Every role group the app uses is
// derived from ROLE_RANK, and ROLE_RANK is pinned to the database's
// private.role_rank by lib/sql-parity.test.ts, so a new role or a re-ranked one
// cannot leave a hand-written list behind.
import { Constants, type Database } from "@/lib/database.types";

export type Role = Database["public"]["Enums"]["user_role"];

/** Lower is more senior. Mirrors private.role_rank (0046). */
export const ROLE_RANK: Record<Role, number> = {
  super_admin: 0,
  partner_admin: 1,
  national_admin: 1,
  state_admin: 2,
  lg_admin: 3,
  ward_admin: 4,
  unit_coordinator: 5,
  leader: 6,
  member: 7,
};

/**
 * Every role, most senior first. Roles of equal rank keep the database enum's
 * order (partner_admin before national_admin).
 */
export const ROLE_ORDER: readonly Role[] = [...Constants.public.Enums.user_role].sort(
  (a, b) => ROLE_RANK[a] - ROLE_RANK[b],
);

function known(role: Role | string | null | undefined): role is Role {
  return typeof role === "string" && role in ROLE_RANK;
}

/**
 * A partner admin: authority is partition-wide (their partner organisation), not
 * nation-wide. Guards that must treat the partner scope specially use this.
 */
export function isPartnerScoped(role: Role | string | null | undefined): boolean {
  return role === "partner_admin";
}

/**
 * The coordinator tiers: everyone who outranks a leader. Leaders manage members;
 * coordinators manage the tiers below them.
 */
export function isCoordinator(role: Role | string | null | undefined): boolean {
  return known(role) && ROLE_RANK[role] < ROLE_RANK.leader;
}

/** Who may apply or decline a correction: the roles review_change_request (0062) accepts. */
export function canReviewCorrections(role: Role | string | null | undefined): boolean {
  return known(role) && ROLE_RANK[role] <= ROLE_RANK.state_admin;
}

/**
 * Country-wide authority: the National Coordinator and everyone above. A partner
 * admin shares the national rank but its authority is its partition, not the
 * country, so it is not national tier.
 */
export function isNationalTier(role: Role | string | null | undefined): boolean {
  return known(role) && ROLE_RANK[role] <= ROLE_RANK.national_admin && !isPartnerScoped(role);
}

/** Who may add a ward the list is missing. Mirrors private.ward_insert_allowed (0069). */
export const WARD_ADDERS: readonly Role[] = ["super_admin", "national_admin", "state_admin", "lg_admin"];

/** Who may add a polling unit. Mirrors private.polling_unit_insert_allowed (0069). */
export const UNIT_ADDERS: readonly Role[] = [
  "super_admin",
  "partner_admin",
  "national_admin",
  "state_admin",
  "lg_admin",
  "ward_admin",
  "unit_coordinator",
];
