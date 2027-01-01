import { beforeEach, describe, expect, it, vi } from "vitest";

// provisionMemberLogin on the shared account path (review F7 item 1): the
// member's partition reaches the login profile, an inactive partner's refusal
// is explained, and a failed link rolls the new login back.

const callerForAction = vi.fn();
const member = vi.fn();
const createAccount = vi.fn();
const linkError = vi.fn();
const profileDelete = vi.fn();
const deleteUser = vi.fn();
const target = vi.fn();
const visibleProfile = vi.fn();
const resetToTemporaryPassword = vi.fn();

vi.mock("@/lib/auth/caller", () => ({ callerForAction: () => callerForAction() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: table === "members" ? member() : visibleProfile() }) }),
      }),
    }),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  isAdminConfigured: () => true,
  ADMIN_NOT_CONFIGURED: "not configured",
  createAdminClient: () => ({
    from: (table: string) =>
      table === "members"
        ? { update: () => ({ eq: async () => ({ error: linkError() }) }) }
        : {
            delete: () => ({ eq: async (...a: unknown[]) => profileDelete(...a) }),
            select: () => ({ eq: () => ({ maybeSingle: async () => target() }) }),
          },
    auth: { admin: { deleteUser: (...a: unknown[]) => deleteUser(...a) } },
  }),
}));
vi.mock("@/lib/accounts", () => ({
  createAccount: (...a: unknown[]) => createAccount(...a),
  resetToTemporaryPassword: (...a: unknown[]) => resetToTemporaryPassword(...a),
}));
vi.mock("@/lib/activity", () => ({ logActivityAs: vi.fn() }));

const { provisionMemberLogin, resetMemberLoginPassword } = await import("./provision-login");
const { PARTNER_SUSPENDED_MESSAGE } = await import("@/lib/partner-suspended");

beforeEach(() => {
  vi.clearAllMocks();
  callerForAction.mockResolvedValue({ ok: true, user: { id: "me" }, profile: { role: "state_admin" } });
  member.mockReturnValue({ id: "m1", full_name: "Ada", email: "ada@x.dev", user_id: null, status: "active", partner_id: "p1" });
  linkError.mockReturnValue(null);
});

describe("provisionMemberLogin", () => {
  it("creates a member-role login carrying the member's partner", async () => {
    createAccount.mockResolvedValue({ ok: true, userId: "u1", tempPassword: "Temp!1" });
    const r = await provisionMemberLogin("m1");
    expect(r).toEqual({ ok: true, tempPassword: "Temp!1", email: "ada@x.dev" });
    expect(createAccount).toHaveBeenCalledWith(expect.anything(), {
      email: "ada@x.dev",
      profile: { role: "member", full_name: "Ada", partner_id: "p1" },
    });
  });

  it("explains a refusal from an inactive partner", async () => {
    createAccount.mockResolvedValue({
      ok: false,
      reason: "profile_failed",
      error: { code: "23514", message: "partner Acme is inactive; registration into it is suspended" },
    });
    expect(await provisionMemberLogin("m1")).toEqual({ ok: false, error: PARTNER_SUSPENDED_MESSAGE });
  });

  it("rolls the login back when linking it to the member fails", async () => {
    createAccount.mockResolvedValue({ ok: true, userId: "u1", tempPassword: "Temp!1" });
    linkError.mockReturnValue({ message: "nope" });
    const r = await provisionMemberLogin("m1");
    expect(r.ok).toBe(false);
    expect(profileDelete).toHaveBeenCalledWith("id", "u1");
    expect(deleteUser).toHaveBeenCalledWith("u1");
  });
});

// Seeing a membership is not authority over the account behind it.
describe("resetMemberLoginPassword", () => {
  const as = (role: string) => callerForAction.mockResolvedValue({ ok: true, user: { id: "me" }, profile: { role } });
  const account = (role: string) => target.mockReturnValue({ data: { role }, error: null });
  beforeEach(() => {
    member.mockReturnValue({ id: "m1", full_name: "Ada", email: "ada@x.dev", user_id: "u1", status: "active" });
    resetToTemporaryPassword.mockResolvedValue("Temp!2");
    visibleProfile.mockReturnValue({ id: "u1" });
  });

  it.each([
    ["leader", "member"],
    ["state_admin", "lg_admin"],
    ["super_admin", "super_admin"],
  ])("lets a %s reset a %s", async (me, them) => {
    as(me);
    account(them);
    expect(await resetMemberLoginPassword("m1")).toMatchObject({ ok: true, tempPassword: "Temp!2" });
    expect(resetToTemporaryPassword).toHaveBeenCalledWith(expect.anything(), "u1");
  });

  it.each([
    ["unit_coordinator", "national_admin"],
    ["state_admin", "state_admin"],
    ["partner_admin", "national_admin"],
    ["national_admin", "super_admin"],
  ])("does not let a %s reset a %s", async (me, them) => {
    as(me);
    account(them);
    expect((await resetMemberLoginPassword("m1")).ok).toBe(false);
    expect(resetToTemporaryPassword).not.toHaveBeenCalled();
  });

  it("does not reset someone junior whose account is in another area", async () => {
    as("state_admin");
    account("lg_admin");
    visibleProfile.mockReturnValue(null);
    expect((await resetMemberLoginPassword("m1")).ok).toBe(false);
    expect(resetToTemporaryPassword).not.toHaveBeenCalled();
  });

  it("still resets a plain member whose account carries no area", async () => {
    as("leader");
    account("member");
    visibleProfile.mockReturnValue(null);
    expect((await resetMemberLoginPassword("m1")).ok).toBe(true);
  });

  it.each([
    ["cannot be read", { data: null, error: { code: "XX000" } }],
    ["is missing", { data: null, error: null }],
    ["has a role it does not know", { data: { role: "new_role" }, error: null }],
  ])("refuses when the account %s", async (_why, answer) => {
    target.mockReturnValue(answer);
    expect((await resetMemberLoginPassword("m1")).ok).toBe(false);
    expect(resetToTemporaryPassword).not.toHaveBeenCalled();
  });
});
