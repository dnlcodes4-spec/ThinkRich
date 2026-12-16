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
