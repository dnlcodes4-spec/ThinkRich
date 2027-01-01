import { beforeEach, describe, expect, it, vi } from "vitest";

// Review F1/F2: a correction review is the database function
// review_change_request (0062), called as the reviewer. The app never writes
// members or change_requests with the service role any more, and it only logs
// and notifies when the database accepted the decision.

const callerForAction = vi.fn();
const rpc = vi.fn();
const adminFrom = vi.fn();
const updateUserById = vi.fn();
const email = vi.fn();
const notify = vi.fn();
const logActivityAs = vi.fn();

vi.mock("@/lib/auth/caller", () => ({ callerForAction: () => callerForAction() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc,
    from: (table: string) => ({ select: () => ({ eq: (_: string, id: string) => ({ maybeSingle: async () => email(table, id) }) }) }),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: adminFrom, auth: { admin: { updateUserById } } }) }));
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
  email.mockReturnValue({ data: { new_value: " New@example.com" }, error: null });
  updateUserById.mockResolvedValue({ error: null });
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
    expect(await reviewChangeRequest(form("approve"))).toEqual({ ok: true, told: false, signIn: true });
  });

  describe("an email correction", () => {
    const accepted = (user: string | null, field = "email") =>
      rpc.mockResolvedValue({ data: [{ member_id: "m1", field, member_user_id: user }], error: null });

    it("changes the email they sign in with, and says so", async () => {
      accepted("u1");
      expect(await reviewChangeRequest(form("approve"))).toEqual({ ok: true, told: true, signIn: true });
      expect(updateUserById).toHaveBeenCalledWith("u1", { email: "new@example.com", email_confirm: true });
      // Not members.email, which staff can edit.
      expect(email).toHaveBeenCalledWith("change_requests", REQ);
      const { body } = notify.mock.calls[0][1];
      expect(body).toBe("From now on, sign in with your new email.");
    });

    it("says when the sign-in email could not change", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      accepted("u1");
      updateUserById.mockResolvedValue({ error: { code: "email_exists" } });
      expect(await reviewChangeRequest(form("approve"))).toMatchObject({ ok: true, signIn: false });
      expect(notify.mock.calls[0][1].body).toContain("Keep signing in with your old one");
    });

    it("does not touch the sign-in when the new email cannot be read back", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      accepted("u1");
      email.mockReturnValue({ data: null, error: { code: "x" } });
      expect(await reviewChangeRequest(form("approve"))).toMatchObject({ signIn: false });
      expect(updateUserById).not.toHaveBeenCalled();
    });

    it("leaves sign-ins alone for a decline, another detail, or someone with no login", async () => {
      accepted("u1");
      await reviewChangeRequest(form("reject"));
      accepted("u1", "full_name");
      await reviewChangeRequest(form("approve"));
      accepted(null);
      await reviewChangeRequest(form("approve"));
      expect(updateUserById).not.toHaveBeenCalled();
    });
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
