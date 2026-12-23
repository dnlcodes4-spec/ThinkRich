import type { PartnerKind } from "@/lib/partners";
import type { IconName } from "./icons";
import { ROLE_RANK, type Role } from "@/lib/roles";

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  /** Compact label for the mobile bottom bar, where five tabs share ~390px. */
  short?: string;
};

// Navigation destinations per role, in display order. The shell renders these as
// a desktop sidebar and a mobile bottom bar (overflow past 5 goes to a "More"
// sheet). Notifications and the profile/sign-out menu live in the header, so they
// are intentionally NOT listed here. Labels use the plain-language glossary.
//
// This mirrors RLS: a member's list never contains an admin destination. The UI
// hiding is a courtesy, not the control (RLS is the boundary, ADR-0005).
const MEMBER: NavItem[] = [
  { href: "/app", label: "Home", icon: "home" },
  { href: "/app/vote", label: "Who to vote for", icon: "vote", short: "Vote" },
  { href: "/app/profile", label: "My details", icon: "profile", short: "Details" },
];

const LEADER: NavItem[] = [
  { href: "/app", label: "Home", icon: "home" },
  { href: "/app/register", label: "Register a voter", icon: "register", short: "Register" },
  { href: "/app/members", label: "My voters", icon: "members", short: "Voters" },
  { href: "/app/kym", label: "Verify a leader", icon: "verify", short: "Verify" },
  { href: "/app/stats", label: "Overview", icon: "overview" },
];

// Coordinator tiers share a base; higher tiers add destinations they can act on.
const COORDINATOR_BASE: NavItem[] = [
  { href: "/app", label: "Home", icon: "home" },
  { href: "/app/members", label: "Registered voters", icon: "members", short: "Voters" },
  { href: "/app/corrections", label: "Correction requests", icon: "inbox", short: "Requests" },
  { href: "/app/stats", label: "Statistics", icon: "overview", short: "Stats" },
  { href: "/app/admin/team", label: "Team", icon: "team" },
  { href: "/app/admin/new-account", label: "Give app access", icon: "access", short: "Access" },
  { href: "/app/kym", label: "Verify a leader", icon: "verify", short: "Verify" },
  // CR-0018: add polling units the INEC seed missed, scoped to the caller's area.
  { href: "/app/geography/add-unit", label: "Add polling unit", icon: "layers", short: "Add unit" },
];

const CANDIDATES: NavItem = {
  href: "/app/admin/candidates",
  label: "Who to vote for",
  icon: "candidates",
  short: "Candidates",
};
const STATES: NavItem = { href: "/app/admin/states", label: "States", icon: "states" };
// Leaders + every coordinator tier may register voters within their scope
// (national anywhere) — CR-0017 item 7.
const REGISTER: NavItem = {
  href: "/app/register",
  label: "Register a voter",
  icon: "register",
  short: "Register",
};
// National only: the platform-wide activity log (RLS restricts reads to them).
const LOGS: NavItem = { href: "/app/logs", label: "Activity", icon: "inbox", short: "Activity" };
// National only: data-quality checks (CR-0033). RLS scopes the reads; this only
// hides the destination for lower tiers.
const DATA_HEALTH: NavItem = { href: "/app/admin/data-health", label: "Data health", icon: "verify", short: "Health" };
// National only: browse the geography data (states / LGAs / wards / polling units).
const GEOGRAPHY: NavItem = { href: "/app/geography", label: "Geography", icon: "layers", short: "Geography" };
// LGA-level and up: add wards the seed missed, scoped to the caller's area
// (mirrors the polling-unit add). Ward/unit tiers are below ward creation.
const ADD_WARD: NavItem = { href: "/app/geography/add-ward", label: "Add ward", icon: "layers", short: "Add ward" };
// Super admin only (CR-0026): onboard and oversee partner organisations. RLS
// (partners_super_all) is the actual boundary; this only hides the destination.
const PARTNERS: NavItem = { href: "/app/admin/partners", label: "Partners", icon: "team", short: "Partners" };
// Super admin only (CR-0032): find a person across all their records and, for a
// deletion request, erase them completely. The erase_person RPC is the control.
const PEOPLE: NavItem = { href: "/app/admin/people", label: "People", icon: "members", short: "People" };

export type { PartnerKind };

// A community partner has one admin, a member list and a count: no sub-accounts,
// no leaders, no "Give app access". Bringing members is its whole purpose, so it
// keeps Register; the rest is trimmed to Home, Members, Stats.
const COMMUNITY_PARTNER: NavItem[] = [
  { href: "/app", label: "Home", icon: "home" },
  { href: "/app/members", label: "Members", icon: "members", short: "Members" },
  REGISTER,
  { href: "/app/stats", label: "Statistics", icon: "overview", short: "Stats" },
];

export function navForRole(
  role: Role | string | null | undefined,
  partnerKind?: PartnerKind,
): NavItem[] {
  // An unknown or missing role gets the least: the member's menu.
  if (typeof role !== "string" || !(role in ROLE_RANK)) return MEMBER;
  const r = role as Role;
  switch (r) {
    case "member":
      return MEMBER;
    case "leader":
      return LEADER;
    // Only the super admin onboards partner organisations, so PARTNERS splits
    // the two national tiers that otherwise share a list.
    case "super_admin":
      return [...COORDINATOR_BASE, ADD_WARD, REGISTER, CANDIDATES, STATES, GEOGRAPHY, PARTNERS, PEOPLE, LOGS, DATA_HEALTH];
    case "national_admin":
      return [...COORDINATOR_BASE, ADD_WARD, REGISTER, CANDIDATES, STATES, GEOGRAPHY, LOGS, DATA_HEALTH];
    // State and LGA coordinators can add wards within their scope; ward admins
    // cannot (they own one ward, not the creation of siblings).
    case "state_admin":
    case "lg_admin":
      return [...COORDINATOR_BASE, ADD_WARD, REGISTER, CANDIDATES];
    // Ward admins are included in candidates: they own their ward's councillor race (CR-0007).
    case "ward_admin":
      return [...COORDINATOR_BASE, REGISTER, CANDIDATES];
    // Partner admins act across their partner organisation, not a geography: no
    // states, geography browser or ward creation. LOGS is included because the
    // activity page admits them and RLS (0046) scopes the log to their partition.
    case "partner_admin":
      return partnerKind === "community"
        ? COMMUNITY_PARTNER
        : [...COORDINATOR_BASE, REGISTER, LOGS];
    case "unit_coordinator":
      return [...COORDINATOR_BASE, REGISTER];
    default: {
      // Every role has a case above, so a new role is a type error here.
      const unhandled: never = r;
      return unhandled;
    }
  }
}

// A destination is active when the path is the item itself or nested under it.
// "/app" only matches exactly, so it isn't lit up on every child route.
export function isActive(pathname: string, href: string): boolean {
  if (href === "/app") return pathname === "/app";
  return pathname === href || pathname.startsWith(href + "/");
}
