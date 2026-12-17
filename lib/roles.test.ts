import { describe, expect, it } from "vitest";
import { Constants } from "@/lib/database.types";
import { isCoordinator, isNationalTier, isPartnerScoped, ROLE_ORDER, type Role } from "./roles";
import { navForRole } from "@/components/app-shell/nav";

// Who belongs to which group, for every role in the database enum. The groups
// are derived from ROLE_RANK; this table is what they must come out as, so a
// re-ranked or new role shows up here as a deliberate change.
const GROUPS: Record<Role, { coordinator: boolean; national: boolean; partner: boolean }> = {
  super_admin: { coordinator: true, national: true, partner: false },
  partner_admin: { coordinator: true, national: false, partner: true },
  national_admin: { coordinator: true, national: true, partner: false },
  state_admin: { coordinator: true, national: false, partner: false },
  lg_admin: { coordinator: true, national: false, partner: false },
  ward_admin: { coordinator: true, national: false, partner: false },
  unit_coordinator: { coordinator: true, national: false, partner: false },
  leader: { coordinator: false, national: false, partner: false },
  member: { coordinator: false, national: false, partner: false },
};

describe("role groups", () => {
  it.each(Constants.public.Enums.user_role)("%s", (role) => {
    expect({
      coordinator: isCoordinator(role),
      national: isNationalTier(role),
      partner: isPartnerScoped(role),
    }).toEqual(GROUPS[role]);
  });

  it("puts an unknown or missing role in no group", () => {
    for (const r of ["owner", "", null, undefined]) {
      expect(isCoordinator(r)).toBe(false);
      expect(isNationalTier(r)).toBe(false);
    }
  });

  it("orders every role most senior first, as the picker always has", () => {
    expect(ROLE_ORDER).toEqual([
      "super_admin",
      "partner_admin",
      "national_admin",
      "state_admin",
      "lg_admin",
      "ward_admin",
      "unit_coordinator",
      "leader",
      "member",
    ]);
  });

  it("gives an unknown role the member's menu", () => {
    expect(navForRole("owner")).toEqual(navForRole("member"));
    expect(navForRole(null)).toEqual(navForRole("member"));
  });
});
