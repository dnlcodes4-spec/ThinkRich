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
const counts = vi.fn(); // what each count over `members`, `partners`, … answers
const keepers = vi.fn();
const rpc = vi.fn();
const notify = vi.fn();
const asked = vi.fn(); // every filter on the list of people who could take the voters

vi.mock("@/lib/auth/caller", () => ({ callerForAction: () => callerForAction() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc,
    from: () => ({
      select: (columns: string) => {
        if (columns === "id") return { eq: async () => counts("seen") };
        if (!columns.includes("lgas")) return { eq: () => ({ maybeSingle: async () => target() }) };
        const query: Record<string, unknown> = { limit: async () => keepers() };
        for (const k of ["eq", "neq", "is", "in", "or", "order"]) query[k] = (...a: unknown[]) => (asked(k, ...a), query);
        return query;
      },
    }),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      update: (patch: unknown) => ({ eq: async () => updateProfile(patch) }),
      select: () => {
        let what = table;
        const query = {
          eq: (c: string) => ((what = c === "user_id" ? "own" : what), query),
          neq: () => ((what = "voters"), query),
          or: () => query,
          filter: () => ((what = "all"), query),
          then: (done: (v: unknown) => unknown) => Promise.resolve(counts(what)).then(done),
        };
        return query;
      },
    }),
    auth: { admin: { updateUserById, deleteUser } },
  }),
}));
vi.mock("@/lib/states", () => ({ openStateFor: (...a: unknown[]) => openStateFor(...a) }));
vi.mock("@/lib/activity", () => ({ logActivityAs: (...a: unknown[]) => logActivityAs(...a) }));
vi.mock("@/lib/notify", () => ({ notify: (...a: unknown[]) => notify(...a) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { beforeDelete, deleteAdminAccount, setAdminStatus } = await import("./actions");
const TARGET = "22222222-2222-4222-8222-222222222222";
const KEEPER = "44444444-4444-4444-8444-444444444444";
const ME = "55555555-5555-4555-8555-555555555555";
const holds = (n: Partial<Record<"members" | "own" | "voters" | "partners" | "partnership_requests" | "all" | "seen", number>>) =>
  counts.mockImplementation((what: keyof typeof n) => ({ count: n[what] ?? 0, error: null }));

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
  holds({});
  keepers.mockReturnValue({ data: [], error: null });
  rpc.mockResolvedValue({ data: 8, error: null });
  notify.mockResolvedValue(1);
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

  it("does not take a failed count for no voters", async () => {
    counts.mockReturnValue({ count: null, error: { code: "x" } });
    expect(await remove()).toMatchObject({ ok: false });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  describe("with voters", () => {
    const handOver = (keeper = KEEPER) => deleteAdminAccount(form({ confirm_name: "Sade Williams", keeper }));
    beforeEach(() => {
      holds({ members: 8, own: 1, voters: 7 });
      callerForAction.mockResolvedValue({ ok: true, user: { id: ME }, profile: { role: "national_admin", full_name: "Ada" } });
    });

    it("hands them over before deleting, and tells the person who gets them", async () => {
      expect(await handOver()).toEqual({ ok: true });
      expect(rpc).toHaveBeenCalledWith("hand_over_voters", { p_from: TARGET, p_to: KEEPER });
      expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(deleteUser.mock.invocationCallOrder[0]);
      expect(logActivityAs.mock.calls.map(([, e]) => e.action)).toEqual(["member.moved", "account.deleted"]);
      expect(notify).toHaveBeenCalledWith([KEEPER], expect.objectContaining({ title: "You now look after 7 more voters" }));
    });

    it("does not notify the person doing it", async () => {
      expect(await handOver(ME)).toEqual({ ok: true });
      expect(notify).not.toHaveBeenCalled();
    });

    it("still deletes when the message could not be sent", async () => {
      notify.mockRejectedValue(new Error("down"));
      expect(await handOver()).toEqual({ ok: true });
    });

    it("moves and deletes nothing when nobody was chosen", async () => {
      expect(await remove()).toMatchObject({ ok: false, message: expect.stringContaining("start again to choose") });
      expect(rpc).not.toHaveBeenCalled();
      expect(deleteUser).not.toHaveBeenCalled();
    });

    it.each([
      ["P0002", "can no longer take"],
      ["42501", "You cannot move"],
      ["23514", "no voter's card number"],
      ["XX000", "Could not move"],
    ])("keeps the account when the hand-over is refused (%s)", async (code, words) => {
      rpc.mockResolvedValue({ data: null, error: { code } });
      expect(await handOver()).toMatchObject({ ok: false, message: expect.stringContaining(words) });
      expect(deleteUser).not.toHaveBeenCalled();
      expect(logActivityAs).not.toHaveBeenCalled();
    });

    it("says the voters moved when only the deletion failed", async () => {
      deleteUser.mockResolvedValue({ error: { code: "x" } });
      expect(await handOver(ME)).toMatchObject({ ok: false, message: expect.stringContaining("The voters moved to you, but") });
    });

    it("moves nothing for someone whose account cannot be deleted anyway", async () => {
      holds({ members: 8, own: 1, voters: 7, partners: 1 });
      expect(await handOver()).toMatchObject({ ok: false, message: expect.stringContaining("partner organisation") });
      expect(rpc).not.toHaveBeenCalled();
    });
  });
});

describe("beforeDelete", () => {
  const check = () => beforeDelete(form({}));
  const as = (partner_id: string | null, theirs: string | null = null) => {
    callerForAction.mockResolvedValue({ ok: true, user: { id: ME }, profile: { role: "super_admin", full_name: "Ada", partner_id } });
    target.mockReturnValue({
      data: { id: TARGET, role: "leader", full_name: "Sade Williams", state_id: "s", lga_id: "l", partner_id: theirs, status: "active" },
      error: null,
    });
  };

  it("counts voters without their own membership, and offers you and the leaders nearby", async () => {
    as(null);
    holds({ members: 9, own: 1, voters: 7 });
    keepers.mockReturnValue({ data: [{ id: KEEPER, full_name: "Grace Eze", polling_units: { name: "Oregun 2" }, lgas: { name: "Ikeja" } }], error: null });
    expect(await check()).toEqual({
      ok: true,
      held: 9,
      others: 8,
      voters: 7,
      more: false,
      keepers: [
        { id: ME, name: "Ada", self: true },
        { id: KEEPER, name: "Grace Eze", place: "Oregun 2, Ikeja", self: false },
      ],
    });
    expect(asked).toHaveBeenCalledWith("is", "partner_id", null);
  });

  it("offers only the partner's own people for a partner's voters", async () => {
    as(null, "p");
    holds({ members: 1, voters: 1 });
    expect(await check()).toMatchObject({ ok: true, keepers: [] });
    expect(asked).toHaveBeenCalledWith("eq", "partner_id", "p");
  });

  it("offers only yourself when some of them live outside your area", async () => {
    as(null);
    holds({ members: 9, own: 1, voters: 7, all: 9, seen: 8 });
    expect(await check()).toMatchObject({ ok: true, outside: true, keepers: [{ id: ME, self: true }] });
    expect(asked).not.toHaveBeenCalled();
  });

  it("does not look for anyone when there is nothing to hand over", async () => {
    expect(await check()).toMatchObject({ ok: true, held: 0, keepers: [] });
    expect(asked).not.toHaveBeenCalled();
  });

  it("says so when a count or the list fails", async () => {
    holds({ members: 1, voters: 1 });
    keepers.mockReturnValue({ data: null, error: { code: "x" } });
    expect(await check()).toMatchObject({ ok: false });
    counts.mockReturnValue({ count: null, error: { code: "x" } });
    expect(await check()).toMatchObject({ ok: false });
  });
});
