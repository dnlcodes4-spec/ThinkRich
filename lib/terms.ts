// Plain-language labels for internal role/status codes, so the UI reads like a
// product, not a database. One source of truth for user-facing terminology.
// (Draft glossary; refine as the client confirms wording.)
import type { Database } from "@/lib/database.types";
import type { Role } from "@/lib/roles";

export type { Role };
type MemberStatus = Database["public"]["Enums"]["member_status"];

const ROLE_LABELS: Record<Role, string> = {
  member: "Member",
  leader: "Leader",
  unit_coordinator: "Unit Coordinator",
  ward_admin: "Ward Coordinator",
  lg_admin: "LGA Coordinator",
  state_admin: "State Coordinator",
  national_admin: "National Coordinator",
  super_admin: "Super Admin",
  partner_admin: "Partner Admin",
};

// The one role vocabulary (review F7 item 2). An unknown or missing role gets an
// empty label, never "Member": a failed lookup must not read as a role.
export function roleLabel(role: Role | string | null | undefined): string {
  return (role && ROLE_LABELS[role as Role]) || "";
}

/** "an LGA Coordinator", "a Leader". */
export function aRole(role: Role): string {
  return `${role === "lg_admin" ? "an" : "a"} ${roleLabel(role)}`;
}

// The role groups live with the rank table they are derived from.
export { isCoordinator, isNationalTier, isPartnerScoped } from "@/lib/roles";

const MEMBER_STATUS_LABELS: Record<MemberStatus, string> = {
  active: "Active",
  frozen: "Paused",
  deleted: "Removed",
};

export function memberStatusLabel(status: MemberStatus | string): string {
  return MEMBER_STATUS_LABELS[status as MemberStatus] ?? status;
}
