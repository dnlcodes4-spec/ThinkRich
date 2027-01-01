import { beforeEach, describe, expect, it, vi } from "vitest";

// Review F1/F2: a correction review is the database function
// review_change_request (0062), called as the reviewer. The app never writes
// members or change_requests with the service role any more, and it only logs
// and notifies when the database accepted the decision.

const callerForAction = vi.fn();
const rpc = vi.fn();
const adminFrom = vi.fn();
const notify = vi.fn();
const logActivityAs = vi.fn();

vi.mock("@/lib/auth/caller", () => ({ callerForAction: () => callerForAction() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: adminFrom }) }));
vi.mock("@/lib/notify", () => ({ notify: (...a: unknown[]) => notify(...a) }));
vi.mock("@/lib/activity", () => ({ logActivityAs: (...a: unknown[]) => logActivityAs(...a) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { reviewChangeRequest } = await import("./detail-actions");
const REQ = "33333333-3333-4333-8333-333333333333";

function form(decision: string, id = REQ) {
  const fd = new FormData();
  fd.set("request_id", id);
  fd.set("decision", decision);
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  callerForAction.mockResolvedValue({ ok: true, user: { id: "me" }, profile: { role: "state_admin" } });
});

describe("reviewChangeRequest", () => {
  it("calls the database function as the reviewer and never the service role", async () => {
    rpc.mockResolvedValue({ data: [{ member_id: "m1", field: "full_name", member_user_id: "u1" }], error: null });
    await reviewChangeRequest(form("approve"));
    expect(rpc).toHaveBeenCalledWith("review_change_request", { p_request: REQ, p_decision: "approve" });
    expect(adminFrom).not.toHaveBeenCalled();
  });

  it("logs and notifies the member after an accepted decision", async () => {
    rpc.mockResolvedValue({ data: [{ member_id: "m1", field: "full_name", member_user_id: "u1" }], error: null });
    await reviewChangeRequest(form("reject"));
    expect(logActivityAs).toHaveBeenCalledWith("me", expect.objectContaining({ action: "correction.declined", subjectId: "m1" }));
    expect(notify).toHaveBeenCalledWith(["u1"], expect.objectContaining({ type: "change_request" }));
  });

  it("still reports the saved decision when the notification fails", async () => {
    rpc.mockResolvedValue({ data: [{ member_id: "m1", field: "email", member_user_id: "u1" }], error: null });
    notify.mockRejectedValueOnce(new Error("down"));
    expect(await reviewChangeRequest(form("approve"))).toEqual({ ok: true, told: false });
  });

  it("does not notify a member without a login", async () => {
    rpc.mockResolvedValue({ data: [{ member_id: "m1", field: "bank_name", member_user_id: null }], error: null });
    await reviewChangeRequest(form("approve"));
    expect(logActivityAs).toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it("does nothing more when the database refuses (scope, not pending, apply failed)", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0002", message: "request is not pending" } });
    await reviewChangeRequest(form("approve"));
    expect(logActivityAs).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it("stops before the call for a role that cannot review", async () => {
    callerForAction.mockResolvedValue({ ok: true, user: { id: "me" }, profile: { role: "leader" } });
    await reviewChangeRequest(form("approve"));
    expect(rpc).not.toHaveBeenCalled();
  });

  it("stops before the call on a bad decision or id", async () => {
    await reviewChangeRequest(form("maybe"));
    await reviewChangeRequest(form("approve", "not-a-uuid"));
    expect(rpc).not.toHaveBeenCalled();
  });

  it("stops when the caller lookup fails", async () => {
    callerForAction.mockResolvedValue({ ok: false, message: "x" });
    await reviewChangeRequest(form("approve"));
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["an email someone else uses", { code: "23505", message: "duplicate key" }, /already uses this email/],
    ["an age under 18", { code: "P0001", message: "Member must be at least 18 years old at registration" }, /under 18/],
    ["a request already decided", { code: "P0002", message: "request is not pending" }, /already decided/],
    ["someone who was removed", { code: "P0002", message: "member has been deleted" }, /was removed/],
    ["another area", { code: "42501", message: "request is outside your scope" }, /cannot decide/],
    ["anything else", { code: "XX000", message: "secret detail" }, /^Nothing was changed\. Please try again\.$/],
  ])("says why it was refused: %s", async (_what, error, words) => {
    rpc.mockResolvedValue({ data: null, error });
    expect(await reviewChangeRequest(form("approve"))).toEqual({ ok: false, message: expect.stringMatching(words) });
  });
});
