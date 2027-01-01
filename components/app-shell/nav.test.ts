import { describe, it, expect } from "vitest";
import { activeItem, navForRole, navSections, phoneTabs } from "./nav";

// CR-0026. A community partner has one admin, a member list and a count: no
// sub-accounts, so the nav drops Team and "Give app access". A political partner
// (or an unspecified kind, for back-compat) keeps the full coordinator set.

const hrefs = (role: string, kind?: "political" | "community") =>
  navForRole(role, kind).map((i) => i.href);

describe("navForRole for a partner admin", () => {
  it("omits team and new-account but keeps register for a community partner", () => {
    const items = hrefs("partner_admin", "community");
    expect(items).not.toContain("/app/admin/team");
    expect(items).not.toContain("/app/admin/new-account");
    expect(items).toContain("/app/register");
    expect(items).toEqual(["/app", "/app/register", "/app/members", "/app/stats"]);
  });

  it("keeps register for a political partner", () => {
    expect(hrefs("partner_admin", "political")).toContain("/app/register");
  });

  it("defaults to the political list when no kind is given (back-compat)", () => {
    expect(navForRole("partner_admin")).toEqual(navForRole("partner_admin", "political"));
    expect(hrefs("partner_admin")).toContain("/app/register");
  });
});

describe("the shell's menu", () => {
  const labels = (items: { label: string }[]) => items.map((i) => i.label);

  it("groups the super admin's destinations and loses none of them", () => {
    const items = navForRole("super_admin");
    const sections = navSections(items);
    expect(sections.map((s) => s.title)).toEqual([undefined, "People and access", "Places", "Records"]);
    expect(labels(sections[0].items)).toEqual([
      "Home",
      "Registered voters",
      "Correction requests",
      "Statistics",
      "Who to vote for",
    ]);
    const shown = sections.flatMap((s) => s.items);
    // Everything except the main action, which is the header button.
    expect(shown).toHaveLength(items.length - 1);
    expect(items.filter((i) => i.primary)).toHaveLength(1);
  });

  it("keeps partner management to the super admin", () => {
    expect(labels(navForRole("super_admin"))).toEqual(expect.arrayContaining(["Partners", "People"]));
    expect(labels(navForRole("national_admin"))).not.toContain("Partners");
    expect(labels(navForRole("national_admin"))).not.toContain("People");
  });

  it("offers Add ward to State and LGA Coordinators only, below national", () => {
    const has = (r: string) => labels(navForRole(r)).includes("Add ward");
    expect([has("state_admin"), has("lg_admin"), has("ward_admin"), has("unit_coordinator")]).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it("fits a leader's five destinations in the bottom bar, with no More page", () => {
    const { tabs, overflow } = phoneTabs(navForRole("leader"));
    expect(labels(tabs)).toEqual(["Home", "Register a voter", "My voters", "Verify a leader", "Overview"]);
    expect(overflow).toEqual([]);
  });

  it("reaches every coordinator destination from the tabs or the More page", () => {
    const items = navForRole("state_admin");
    const { tabs, overflow } = phoneTabs(items);
    expect(labels(tabs)).toEqual(["Home", "Registered voters", "Correction requests", "Statistics"]);
    expect(tabs.length + overflow.length).toBe(items.length);
  });

  it("lights up one destination: the closest match", () => {
    const items = navForRole("super_admin");
    expect(activeItem("/app/geography/add-ward", items)?.label).toBe("Add ward");
    expect(activeItem("/app/geography", items)?.label).toBe("Geography");
    expect(activeItem("/app/members/123", items)?.label).toBe("Registered voters");
    expect(activeItem("/app", items)?.label).toBe("Home");
    expect(activeItem("/app/account", items)).toBeUndefined();
  });
});
