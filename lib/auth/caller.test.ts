import { beforeEach, describe, expect, it, vi } from "vitest";

// Who is calling, and what is their profile. This used to be re-derived in every
// page and action, and every copy collapsed "the profile query ERRORED" into "no
// profile", which then became "member" (app/app/page.tsx) or "your role cannot do
// this" (new-account). Reproduced in production on 2026-12-16: a super admin, just
// signed in, was shown the member dashboard because one profiles read failed while
// the auth check and the membership read in the same render succeeded.
//
// These tests pin the one rule that matters: an error is never a role.

const getUser = vi.fn();
const profileRead = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: () => getUser() },
    from: (table: string) => {
      if (table !== "profiles") throw new Error(`unexpected table ${table}`);
      return { select: () => ({ eq: () => ({ maybeSingle: async () => profileRead() }) }) };
    },
  }),
}));

import { lookupCaller, CallerLookupError } from "./caller";

const USER = { id: "11111111-1111-1111-1111-111111111111", email: "someone@example.com" };
const PROFILE = {
  id: USER.id,
  role: "super_admin",
  full_name: "Dev Support",
  state_id: null,
  lga_id: null,
  ward_id: null,
  polling_unit_id: null,
  partner_id: null,
  vin_id: null,
  status: "active",
};
const noWait = { retryDelayMs: 0 };

beforeEach(() => {
  getUser.mockReset();
  profileRead.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("lookupCaller", () => {
  it("returns the user and profile when both reads succeed", async () => {
    getUser.mockResolvedValue({ data: { user: USER }, error: null });
    profileRead.mockResolvedValue({ data: PROFILE, error: null });

    const c = await lookupCaller(noWait);

    expect(c).toEqual({ status: "ok", user: USER, profile: PROFILE });
  });

  it("is signed_out when there is no session", async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { name: "AuthSessionMissingError", status: 400, message: "Auth session missing!" },
    });

    expect(await lookupCaller(noWait)).toEqual({ status: "signed_out" });
    expect(profileRead).not.toHaveBeenCalled();
  });

  it("is signed_out when Auth rejects the token (401/403)", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthApiError", status: 403, message: "bad jwt" } });

    expect(await lookupCaller(noWait)).toEqual({ status: "signed_out" });
  });

  it("retries a failed profile read and succeeds", async () => {
    getUser.mockResolvedValue({ data: { user: USER }, error: null });
    profileRead
      .mockResolvedValueOnce({ data: null, error: { code: "PGRST303", message: "JWT issued at future" } })
      .mockResolvedValueOnce({ data: PROFILE, error: null });

    const c = await lookupCaller(noWait);

    expect(c).toEqual({ status: "ok", user: USER, profile: PROFILE });
    expect(profileRead).toHaveBeenCalledTimes(2);
    // The first failure is still logged, so we learn what actually happens in prod.
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("PGRST303"));
  });

  it("keeps retrying through the post-sign-in window (seen in prod: tokens rejected at 1-2s old)", async () => {
    getUser.mockResolvedValue({ data: { user: USER }, error: null });
    profileRead
      .mockResolvedValueOnce({ data: null, error: { code: "PGRST303", message: "JWT issued at future" } })
      .mockResolvedValueOnce({ data: null, error: { code: "PGRST303", message: "JWT issued at future" } })
      .mockResolvedValueOnce({ data: PROFILE, error: null });

    expect(await lookupCaller(noWait)).toEqual({ status: "ok", user: USER, profile: PROFILE });
    expect(profileRead).toHaveBeenCalledTimes(3);
  });

  it("reports an error, never a role, when every profile attempt fails", async () => {
    getUser.mockResolvedValue({ data: { user: USER }, error: null });
    profileRead.mockResolvedValue({ data: null, error: { code: "PGRST303", message: "JWT issued at future" } });

    const c = await lookupCaller(noWait);

    expect(c).toEqual({ status: "error", stage: "profile", code: "PGRST303" });
    expect(profileRead).toHaveBeenCalledTimes(3);
  });

  it("distinguishes a genuinely missing profile from an error", async () => {
    getUser.mockResolvedValue({ data: { user: USER }, error: null });
    profileRead.mockResolvedValue({ data: null, error: null });

    expect(await lookupCaller(noWait)).toEqual({ status: "no_profile", user: USER });
  });

  it("retries a transient Auth failure, then reports it as an error", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthRetryableFetchError", status: 0, message: "fetch failed" } });

    const c = await lookupCaller(noWait);

    expect(c).toEqual({ status: "error", stage: "auth", code: "AuthRetryableFetchError" });
    expect(getUser).toHaveBeenCalledTimes(3);
    expect(profileRead).not.toHaveBeenCalled();
  });

  it("never writes the user's email to the log", async () => {
    getUser.mockResolvedValue({ data: { user: USER }, error: null });
    // Error messages can echo request data, so only the code may be logged.
    profileRead.mockResolvedValue({ data: null, error: { code: "PGRST303", message: `no row for ${USER.email}` } });

    await lookupCaller(noWait);

    const logged = vi.mocked(console.error).mock.calls.flat().join(" ");
    expect(logged).not.toContain(USER.email);
  });
});

describe("CallerLookupError", () => {
  it("carries the stage and code without user data", () => {
    const e = new CallerLookupError("profile", "PGRST303");
    expect(e.message).toBe("Caller lookup failed at profile (PGRST303)");
    expect(e).toBeInstanceOf(Error);
  });
});

describe("requireCaller and callerForAction", () => {
  // getCaller uses the default retry delays, so a failure case waits ~1.5 s.
  it("callerForAction reports a lookup failure as a failure, not a role", async () => {
    const { callerForAction, LOOKUP_FAILED_MESSAGE } = await import("./caller");
    getUser.mockResolvedValue({ data: { user: USER }, error: null });
    profileRead.mockResolvedValue({ data: null, error: { code: "PGRST303" } });
    expect(await callerForAction()).toEqual({ ok: false, message: LOOKUP_FAILED_MESSAGE });
  });

  it("callerForAction returns the caller when the lookup succeeds", async () => {
    const { callerForAction } = await import("./caller");
    getUser.mockResolvedValue({ data: { user: USER }, error: null });
    profileRead.mockResolvedValue({ data: PROFILE, error: null });
    expect(await callerForAction()).toMatchObject({ ok: true, profile: { role: "super_admin" } });
  });

  it("requireCaller throws CallerLookupError for a missing profile", async () => {
    const { requireCaller } = await import("./caller");
    getUser.mockResolvedValue({ data: { user: USER }, error: null });
    profileRead.mockResolvedValue({ data: null, error: null });
    await expect(requireCaller()).rejects.toBeInstanceOf(CallerLookupError);
  });

  it("requireCaller sends a signed-out caller to /login", async () => {
    const { requireCaller } = await import("./caller");
    getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthSessionMissingError" } });
    await expect(requireCaller()).rejects.toThrow(/NEXT_REDIRECT/);
  });
});
