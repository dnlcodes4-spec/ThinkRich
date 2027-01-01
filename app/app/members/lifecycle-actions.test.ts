import { beforeEach, describe, expect, it, vi } from "vitest";

// Reactivate and delete are destructive and run partly on the service role. A
// failed caller lookup used to come back as `role: null`, which slipped past the
// `role === "member"` refusal, so both actions carried on for a caller whose
// role was unknown (review F3). These pin that a failed lookup stops before any
// read or write.

const callerForAction = vi.fn();
const createClient = vi.fn();
const createAdminClient = vi.fn();

vi.mock("@/lib/auth/caller", () => ({ callerForAction: () => callerForAction() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => createClient() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => createAdminClient() }));
vi.mock("@/lib/notify", () => ({ notify: vi.fn() }));
vi.mock("@/lib/activity", () => ({ logActivityAs: vi.fn() }));
const drainErasures = vi.fn();
vi.mock("@/lib/erasure", () => ({ drainErasures: (...a: unknown[]) => drainErasures(...a) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { reactivateMember, deleteMember } = await import("./lifecycle-actions");

function form() {
  const fd = new FormData();
  fd.set("member_id", "11111111-1111-4111-8111-111111111111");
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  callerForAction.mockResolvedValue({ ok: false, message: "We could not confirm your account just now." });
});

describe("member lifecycle with a failed caller lookup", () => {
  it("reactivateMember reads and writes nothing", async () => {
    await reactivateMember(form());
    expect(createClient).not.toHaveBeenCalled();
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("deleteMember reads and writes nothing", async () => {
    await deleteMember(form());
    expect(createClient).not.toHaveBeenCalled();
    expect(createAdminClient).not.toHaveBeenCalled();
  });
});

// Review F1/F2 (0063): each step is one database function called as the
// caller. The service role is touched only after a deletion commits, for the
// Storage photo and the Auth user, which live outside Postgres.
describe("member lifecycle through the database functions", () => {
  const rpc = vi.fn();

  beforeEach(() => {
    callerForAction.mockResolvedValue({ ok: true, user: { id: "me" }, profile: { role: "state_admin" } });
    createClient.mockResolvedValue({ rpc });
    createAdminClient.mockReturnValue({});
    drainErasures.mockResolvedValue({ done: 0, failed: 0, gaveUp: 0 });
  });

  it("reactivateMember calls reactivate_member and never the service role", async () => {
    rpc.mockResolvedValue({ data: [{ full_name: "Ada", user_id: "u1" }], error: null });
    await reactivateMember(form());
    expect(rpc).toHaveBeenCalledWith("reactivate_member", { p_member: "11111111-1111-4111-8111-111111111111" });
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  // What to remove is queued by delete_member() itself (0070); the action only
  // drains the queue. lib/erasure.test.ts covers the removal.
  it("deleteMember drains the erasure queue after the database commits", async () => {
    rpc.mockResolvedValue({
      data: [{ full_name: "Ada", passport_photo_url: "p/1.jpg", delete_auth_user: "u1" }],
      error: null,
    });
    await deleteMember(form());
    expect(rpc).toHaveBeenCalledWith("delete_member", { p_member: "11111111-1111-4111-8111-111111111111" });
    expect(drainErasures).toHaveBeenCalledTimes(1);
  });

  it("deleteMember touches nothing outside Postgres when the database refuses", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0002", message: "retention window has not elapsed" } });
    await deleteMember(form());
    expect(createAdminClient).not.toHaveBeenCalled();
    expect(drainErasures).not.toHaveBeenCalled();
  });

  it("a member role never makes the staff calls", async () => {
    callerForAction.mockResolvedValue({ ok: true, user: { id: "me" }, profile: { role: "member" } });
    await reactivateMember(form());
    await deleteMember(form());
    expect(rpc).not.toHaveBeenCalled();
  });

  it("says why when the database refuses, instead of doing nothing", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0002", message: "membership is not paused" } });
    expect(await reactivateMember(form())).toMatchObject({ ok: false, message: expect.stringMatching(/no longer paused/) });
    expect(await deleteMember(form())).toMatchObject({ ok: false, message: expect.stringMatching(/Nothing was deleted/) });
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "outside your scope" } });
    expect(await reactivateMember(form())).toMatchObject({ ok: false, message: expect.stringMatching(/cannot do this/) });
  });
});
