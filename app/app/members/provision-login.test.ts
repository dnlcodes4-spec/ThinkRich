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

vi.mock("@/lib/auth/caller", () => ({ callerForAction: () => callerForAction() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: member() }) }) }) }),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  isAdminConfigured: () => true,
  ADMIN_NOT_CONFIGURED: "not configured",
  createAdminClient: () => ({
    from: (table: string) =>
      table === "members"
        ? { update: () => ({ eq: async () => ({ error: linkError() }) }) }
        : { delete: () => ({ eq: async (...a: unknown[]) => profileDelete(...a) }) },
    auth: { admin: { deleteUser: (...a: unknown[]) => deleteUser(...a) } },
  }),
}));
vi.mock("@/lib/accounts", () => ({
  createAccount: (...a: unknown[]) => createAccount(...a),
  resetToTemporaryPassword: vi.fn(),
}));
vi.mock("@/lib/activity", () => ({ logActivityAs: vi.fn() }));

const { provisionMemberLogin } = await import("./provision-login");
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
