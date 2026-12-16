// Plain-language labels for internal role/status codes, so the UI reads like a
// product, not a database. One source of truth for user-facing terminology.
// (Draft glossary; refine as the client confirms wording.)
import type { Database } from "@/lib/database.types";

export type Role = Database["public"]["Enums"]["user_role"];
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

// The coordinator tiers (everyone above a leader). Members and leaders are not
// "coordinators"; leaders manage members, coordinators manage the tiers below.
export function isCoordinator(role: Role | string | null | undefined): boolean {
  return (
    role === "unit_coordinator" ||
    role === "ward_admin" ||
    role === "lg_admin" ||
    role === "state_admin" ||
    role === "national_admin" ||
    role === "super_admin" ||
    role === "partner_admin"
  );
}

// A partner admin: authority is partition-wide (their partner organisation), not
// nation-wide. Guards that must treat the partner scope specially use this.
export function isPartnerScoped(role: Role | string | null | undefined): boolean {
  return role === "partner_admin";
}

// Roles with country-wide authority: the National Coordinator and the owner (Super Admin).
// Use this wherever a guard should admit both, so an above-national role never gets missed.
export function isNationalTier(role: Role | string | null | undefined): boolean {
  return role === "national_admin" || role === "super_admin";
}

const MEMBER_STATUS_LABELS: Record<MemberStatus, string> = {
  active: "Active",
  frozen: "Paused",
  deleted: "Removed",
};

export function memberStatusLabel(status: MemberStatus | string): string {
  return MEMBER_STATUS_LABELS[status as MemberStatus] ?? status;
}
