import { beforeEach, describe, expect, it, vi } from "vitest";

// Deactivating a state's last state admin closes the state in the database
// (0031). Reactivating them must reopen it through openStateFor, which itself
// respects an admin's manual close (0061). Before, nothing reopened it.

const callerForAction = vi.fn();
const target = vi.fn();
const openStateFor = vi.fn();

vi.mock("@/lib/auth/caller", () => ({ callerForAction: () => callerForAction() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: target() }) }) }) }),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({ update: () => ({ eq: async () => ({ error: null }) }) }),
    auth: { admin: { updateUserById: async () => ({ error: null }) } },
  }),
}));
vi.mock("@/lib/states", () => ({ openStateFor: (...a: unknown[]) => openStateFor(...a) }));
vi.mock("@/lib/activity", () => ({ logActivityAs: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { setAdminStatus } = await import("./actions");
const TARGET = "22222222-2222-4222-8222-222222222222";

function form(active: boolean) {
  const fd = new FormData();
  fd.set("profile_id", TARGET);
  fd.set("active", String(active));
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  callerForAction.mockResolvedValue({ ok: true, user: { id: "me" }, profile: { role: "national_admin" } });
});

describe("setAdminStatus", () => {
  it("reactivating a state admin reopens their state", async () => {
    target.mockReturnValue({ id: TARGET, role: "state_admin", full_name: "SA", state_id: "oyo" });
    await setAdminStatus(form(true));
    expect(openStateFor).toHaveBeenCalledWith("me", "oyo");
  });

  it("deactivating does not try to open anything", async () => {
    target.mockReturnValue({ id: TARGET, role: "state_admin", full_name: "SA", state_id: "oyo" });
    await setAdminStatus(form(false));
    expect(openStateFor).not.toHaveBeenCalled();
  });

  it("reactivating a lower role does not open a state", async () => {
    target.mockReturnValue({ id: TARGET, role: "lg_admin", full_name: "LG", state_id: "oyo" });
    await setAdminStatus(form(true));
    expect(openStateFor).not.toHaveBeenCalled();
  });
});
