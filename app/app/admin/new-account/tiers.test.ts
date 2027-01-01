import { describe, it, expect } from "vitest";
import { allowedTargets, isChangeableRole, manageableRoles, missingLevels, scopeColumnsToClear } from "./tiers";

// A partner admin shares rank 1 with the national admin, so `allowedTargets`
// already offers every role strictly below rank 1 and never super_admin,
// partner_admin or national_admin. This locks that in (CR-0026 / T-100).
describe("allowedTargets", () => {
  it("lets a partner_admin target state_admin..leader, never national/super/partner", () => {
    const targets = allowedTargets("partner_admin").map((t) => t.role);
    expect(targets).toEqual([
      "state_admin",
      "lg_admin",
      "ward_admin",
      "unit_coordinator",
      "leader",
    ]);
  });
});

// A role change must null every scope column deeper than the target role's own
// level, mirroring the DB's `profiles_scope_matches_role` check (0040). Without
// this, promoting e.g. a ward_admin to lg_admin leaves `ward_id` set, and the
// check constraint rejects the update.
describe("scopeColumnsToClear", () => {
  it("clears nothing for a level-less role (super/national admin already has none set)", () => {
    expect(scopeColumnsToClear(null)).toEqual(["state_id", "lga_id", "ward_id", "polling_unit_id"]);
  });

  it("keeps only state for state_admin", () => {
    expect(scopeColumnsToClear("state")).toEqual(["lga_id", "ward_id", "polling_unit_id"]);
  });

  it("keeps state and lga for lg_admin", () => {
    expect(scopeColumnsToClear("lga")).toEqual(["ward_id", "polling_unit_id"]);
  });

  it("keeps state, lga and ward for ward_admin", () => {
    expect(scopeColumnsToClear("ward")).toEqual(["polling_unit_id"]);
  });

  it("clears nothing for a polling-unit-level role (leader/unit_coordinator/member)", () => {
    expect(scopeColumnsToClear("polling_unit")).toEqual([]);
  });
});

// A role picker is manageableRoles narrowed by isChangeableRole. The super admin
// manages the unscoped tiers too, but changeRole refuses them, so offering them
// produced a picker whose top three choices always failed.
describe("role picker for changeRole", () => {
  it("never offers an unscoped tier, even to a super admin", () => {
    expect(manageableRoles("super_admin").filter(isChangeableRole)).toEqual([
      "state_admin",
      "lg_admin",
      "ward_admin",
      "unit_coordinator",
      "leader",
    ]);
  });

  it("offers a unit coordinator exactly one promotion: leader", () => {
    expect(manageableRoles("unit_coordinator").filter(isChangeableRole)).toEqual(["leader"]);
  });

  it("offers a leader nothing", () => {
    expect(manageableRoles("leader").filter(isChangeableRole)).toEqual([]);
  });
});

describe("missingLevels", () => {
  const lga = { state_id: "s", lga_id: "l", ward_id: null, polling_unit_id: null };
  it("is what the role needs and the record lacks, widest first", () => {
    expect(missingLevels("leader", lga)).toEqual(["ward", "polling_unit"]);
    expect(missingLevels("ward_admin", lga)).toEqual(["ward"]);
    expect(missingLevels("state_admin", lga)).toEqual([]);
    expect(missingLevels("lg_admin", { state_id: null, lga_id: null, ward_id: null, polling_unit_id: null })).toEqual(["state", "lga"]);
  });
  it("asks nothing for a member, whose membership has the area", () => {
    expect(missingLevels("member", lga)).toEqual([]);
  });
});
