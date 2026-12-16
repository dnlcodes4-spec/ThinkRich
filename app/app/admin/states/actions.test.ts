import { beforeEach, describe, expect, it, vi } from "vitest";

// The manual switch records whether an admin closed the state on purpose
// (closed_by_admin, 0061), so appointments can respect it.

const update = vi.fn();
const callerForAction = vi.fn();

vi.mock("@/lib/auth/caller", () => ({ callerForAction: () => callerForAction() }));
vi.mock("@/lib/activity", () => ({ logActivityAs: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      update: (row: unknown) => {
        update(row);
        const chain = { eq: () => chain, select: () => chain, maybeSingle: async () => ({ data: { id: "s", name: "Oyo" } }) };
        return chain;
      },
    }),
  }),
}));

const { setStateActive } = await import("./actions");
const STATE = "11111111-1111-4111-8111-111111111111";

function form(active: boolean) {
  const fd = new FormData();
  fd.set("state_id", STATE);
  fd.set("active", String(active));
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  callerForAction.mockResolvedValue({ ok: true, user: { id: "u" }, profile: { role: "super_admin" } });
});

describe("setStateActive", () => {
  it("closing by hand records the override", async () => {
    await setStateActive(form(false));
    expect(update).toHaveBeenCalledWith({ is_active: false, closed_by_admin: true });
  });

  it("opening by hand clears it", async () => {
    await setStateActive(form(true));
    expect(update).toHaveBeenCalledWith({ is_active: true, closed_by_admin: false });
  });

  it("does nothing for a caller below the national tier", async () => {
    callerForAction.mockResolvedValue({ ok: true, user: { id: "u" }, profile: { role: "state_admin" } });
    await setStateActive(form(false));
    expect(update).not.toHaveBeenCalled();
  });
});
