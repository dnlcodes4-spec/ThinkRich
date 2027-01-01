import { beforeEach, describe, expect, it, vi } from "vitest";

// Review F1/F2: a member files a correction through the database function
// submit_change_request (0062), which derives the member from the session.
// The service role is used only to find the reviewers to notify.

const getCaller = vi.fn();
const member = vi.fn();
const rpc = vi.fn();
const adminFrom = vi.fn();
const notify = vi.fn();

vi.mock("@/lib/auth/caller", () => ({
  getCaller: () => getCaller(),
  LOOKUP_FAILED_MESSAGE: "lookup failed",
  SIGNED_OUT_MESSAGE: "signed out",
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: member() }) }) }) }),
    rpc,
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: adminFrom }) }));
vi.mock("@/lib/notify", () => ({ notify: (...a: unknown[]) => notify(...a) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { submitChangeRequest } = await import("./change-request-actions");

function form(field: string, value: string, reason = "") {
  const fd = new FormData();
  fd.set("field", field);
  fd.set("new_value", value);
  fd.set("reason", reason);
  return fd;
}
const idle = { status: "idle" as const };

beforeEach(() => {
  vi.clearAllMocks();
  getCaller.mockResolvedValue({ status: "ok", user: { id: "u1" }, profile: { role: "member" } });
  member.mockReturnValue({ id: "m1", status: "active", full_name: "Ada", state_id: "s1" });
  adminFrom.mockReturnValue({
    select: () => ({ eq: () => ({ eq: async () => ({ data: [{ id: "sa1" }] }) }) }),
  });
});

describe("submitChangeRequest", () => {
  it("files through the database function with a lower-cased email", async () => {
    rpc.mockResolvedValue({ data: "r1", error: null });
    const res = await submitChangeRequest(idle, form("email", "Ada@Example.COM", "typo"));
    expect(res.status).toBe("success");
    expect(rpc).toHaveBeenCalledWith("submit_change_request", {
      p_field: "email",
      p_new_value: "ada@example.com",
      p_reason: "typo",
    });
    expect(notify).toHaveBeenCalledWith(["sa1"], expect.objectContaining({ type: "change_request" }));
  });

  it("passes no reason when none was given", async () => {
    rpc.mockResolvedValue({ data: "r1", error: null });
    await submitChangeRequest(idle, form("full_name", "Ada Obi"));
    expect(rpc).toHaveBeenCalledWith("submit_change_request", {
      p_field: "full_name",
      p_new_value: "Ada Obi",
      p_reason: undefined,
    });
  });

  it("explains a second pending request for the same field", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23505" } });
    const res = await submitChangeRequest(idle, form("full_name", "Ada Obi"));
    expect(res).toMatchObject({ status: "error", message: "You already have a pending request for that field." });
    expect(notify).not.toHaveBeenCalled();
  });

  it("reports a date the database could not read as an invalid date", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "22008" } });
    const res = await submitChangeRequest(idle, form("date_of_birth", "2001-02-30"));
    expect(res.fieldErrors).toEqual({ new_value: "Enter a real date, like 14 5 1992." });
  });

  it("refuses a field outside the list before calling the database", async () => {
    const res = await submitChangeRequest(idle, form("vin", "X"));
    expect(res.status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("does not turn a failed lookup into a submission", async () => {
    getCaller.mockResolvedValue({ status: "error" });
    const res = await submitChangeRequest(idle, form("full_name", "Ada Obi"));
    expect(res).toMatchObject({ status: "error", message: "lookup failed" });
    expect(rpc).not.toHaveBeenCalled();
  });
});
