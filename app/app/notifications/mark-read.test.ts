import { beforeEach, describe, expect, it, vi } from "vitest";

// Review F1/F2: marking notifications read goes through the caller's own
// client; RLS (0062) limits it to their rows and to read_at. No service role.

const getCaller = vi.fn();
const calls: unknown[][] = [];
const adminClient = vi.fn();

function chain(): Record<string, unknown> {
  const c: Record<string, unknown> = {};
  for (const m of ["update", "eq", "is"]) {
    c[m] = (...a: unknown[]) => {
      calls.push([m, ...a]);
      return c;
    };
  }
  return c;
}

vi.mock("@/lib/auth/caller", () => ({ getCaller: () => getCaller(), callerForAction: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: () => chain() }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => adminClient() }));
vi.mock("@/lib/notify", () => ({ notify: vi.fn() }));
vi.mock("@/lib/activity", () => ({ logActivityAs: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { markRead, markAllRead } = await import("./actions");
const ID = "44444444-4444-4444-8444-444444444444";

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  getCaller.mockResolvedValue({ status: "ok", user: { id: "u1" }, profile: { role: "member" } });
});

describe("mark notifications read", () => {
  it("markRead updates one of the caller's own rows with their client", async () => {
    const fd = new FormData();
    fd.set("id", ID);
    await markRead(fd);
    expect(calls).toContainEqual(["eq", "id", ID]);
    expect(calls).toContainEqual(["eq", "user_id", "u1"]);
    expect(adminClient).not.toHaveBeenCalled();
  });

  it("markAllRead updates the caller's unread rows with their client", async () => {
    await markAllRead();
    expect(calls).toContainEqual(["eq", "user_id", "u1"]);
    expect(calls).toContainEqual(["is", "read_at", null]);
    expect(adminClient).not.toHaveBeenCalled();
  });

  it("does nothing when signed out", async () => {
    getCaller.mockResolvedValue({ status: "signed_out" });
    await markAllRead();
    expect(calls).toHaveLength(0);
  });
});
