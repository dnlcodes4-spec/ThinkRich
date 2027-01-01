import { beforeEach, describe, expect, it, vi } from "vitest";

// Pausing a state's last state admin closes the state in the database (0031).
// Reactivating them must reopen it through openStateFor, which itself respects an
// admin's manual close (0061). And a write that fails has to be said: both
// actions used to report nothing at all.

const callerForAction = vi.fn();
const target = vi.fn();
const openStateFor = vi.fn();
const logActivityAs = vi.fn();
const updateProfile = vi.fn();
const updateUserById = vi.fn();
const deleteUser = vi.fn();
const held = vi.fn();
const own = vi.fn();

vi.mock("@/lib/auth/caller", () => ({ callerForAction: () => callerForAction() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => target() }) }) }),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      update: (patch: unknown) => ({ eq: async () => updateProfile(patch) }),
      select: (_: string, options?: unknown) => ({
        eq: () => (options ? Promise.resolve(held()) : { maybeSingle: async () => own() }),
      }),
    }),
    auth: { admin: { updateUserById, deleteUser } },
  }),
}));
vi.mock("@/lib/states", () => ({ openStateFor: (...a: unknown[]) => openStateFor(...a) }));
vi.mock("@/lib/activity", () => ({ logActivityAs: (...a: unknown[]) => logActivityAs(...a) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { deleteAdminAccount, setAdminStatus } = await import("./actions");
const TARGET = "22222222-2222-4222-8222-222222222222";

function form(fields: Record<string, string>) {
  const fd = new FormData();
  fd.set("profile_id", TARGET);
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
const status = (active: boolean) => setAdminStatus(form({ active: String(active) }));
const person = (role: string, now = "active") =>
  target.mockReturnValue({ data: { id: TARGET, role, full_name: "Sade Williams", state_id: "oyo", status: now }, error: null });

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  callerForAction.mockResolvedValue({ ok: true, user: { id: "me" }, profile: { role: "national_admin" } });
  person("lg_admin");
  updateProfile.mockReturnValue({ error: null });
  updateUserById.mockResolvedValue({ error: null });
  deleteUser.mockResolvedValue({ error: null });
  held.mockReturnValue({ count: 0, error: null });
  own.mockReturnValue({ data: null });
});

describe("setAdminStatus", () => {
  it("reactivating a state admin reopens their state", async () => {
    person("state_admin");
    expect(await status(true)).toEqual({ ok: true });
    expect(openStateFor).toHaveBeenCalledWith("me", "oyo");
  });

  it("pausing does not try to open anything", async () => {
    person("state_admin");
    await status(false);
    expect(openStateFor).not.toHaveBeenCalled();
  });

  it("reactivating a lower role does not open a state", async () => {
    await status(true);
    expect(openStateFor).not.toHaveBeenCalled();
  });

  it("changes nothing when the login cannot be switched off", async () => {
    updateUserById.mockResolvedValue({ error: { code: "x" } });
    expect(await status(false)).toMatchObject({ ok: false, message: expect.stringContaining("Nothing was changed") });
    expect(updateProfile).not.toHaveBeenCalled();
    expect(logActivityAs).not.toHaveBeenCalled();
  });

  it("puts the login back when the profile could not be changed", async () => {
    updateProfile.mockReturnValue({ error: { code: "x", message: "no" } });
    expect(await status(false)).toMatchObject({ ok: false });
    expect(updateUserById.mock.calls.map(([, patch]) => patch.ban_duration)).toEqual(["876000h", "none"]);
    expect(logActivityAs).not.toHaveBeenCalled();
  });

  it("leaves an already paused login off when the pause fails", async () => {
    person("lg_admin", "inactive");
    updateProfile.mockReturnValue({ error: { code: "x", message: "no" } });
    await status(false);
    expect(updateUserById.mock.calls.at(-1)?.[1].ban_duration).toBe("876000h");
  });

  it("does not claim nothing changed when undoing failed too", async () => {
    updateProfile.mockReturnValue({ error: { code: "x", message: "no" } });
    updateUserById.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { code: "x" } });
    expect(await status(false)).toMatchObject({ ok: false, message: expect.stringContaining("half worked") });
  });

  it("says when a missing card number is what stops a reactivation", async () => {
    updateProfile.mockReturnValue({ error: { code: "23514", message: 'violates check constraint "profiles_vin_required"' } });
    expect(await status(true)).toMatchObject({ ok: false, message: expect.stringContaining("VIN") });
  });

  it.each(["national_admin", "partner_admin", "member"])("refuses to touch a %s for a National Coordinator", async (role) => {
    person(role);
    expect(await status(false)).toMatchObject({ ok: false });
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("does not take a failed lookup for a missing person", async () => {
    target.mockReturnValue({ data: null, error: { code: "x" } });
    expect(await status(false)).toMatchObject({ ok: false, message: expect.stringContaining("Could not check") });
  });
});

describe("deleteAdminAccount", () => {
  const remove = (typed = "sade williams ") => deleteAdminAccount(form({ confirm_name: typed }));

  it("deletes when the name matches and nobody is registered under them", async () => {
    expect(await remove()).toEqual({ ok: true });
    expect(deleteUser).toHaveBeenCalledWith(TARGET);
  });

  it.each(["", "Sade"])("refuses the name %j", async (typed) => {
    expect(await remove(typed)).toMatchObject({ ok: false, message: expect.stringContaining("does not match") });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("refuses while they have voters, and does not count themselves", async () => {
    held.mockReturnValue({ count: 8, error: null });
    own.mockReturnValue({ data: { registered_by: TARGET } });
    expect(await remove()).toMatchObject({ message: "7 voters are registered under Sade Williams, counting any removed ones, so their account cannot be deleted. Pausing it stops them signing in." });
    held.mockReturnValue({ count: 1, error: null });
    expect(await remove()).toMatchObject({ message: expect.stringContaining("own membership") });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("does not take a failed count for no voters", async () => {
    held.mockReturnValue({ count: null, error: { code: "x" } });
    expect(await remove()).toMatchObject({ ok: false });
    expect(deleteUser).not.toHaveBeenCalled();
  });
});
