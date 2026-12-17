import { describe, expect, it, vi } from "vitest";
import { claimVin, createAccount, resetToTemporaryPassword } from "./accounts";

// Review F7 item 1: the one account-creation path. These pin the behaviour the
// four former copies shared, so it cannot drift per caller again.

type Fake = ReturnType<typeof fakeAdmin>;
function fakeAdmin(opts: {
  createUser?: { data: unknown; error: unknown };
  profileError?: unknown;
  vinOnMember?: boolean;
  vinOnProfile?: boolean;
  upsertError?: unknown;
} = {}) {
  const deleteUser = vi.fn(async () => ({ error: null }));
  const insert = vi.fn(async () => ({ error: opts.profileError ?? null }));
  const upsert = vi.fn(async () => ({ error: opts.upsertError ?? null }));
  const createUser = vi.fn(async () => opts.createUser ?? { data: { user: { id: "u1" } }, error: null });
  const updateUserById = vi.fn(async () => ({ error: null }));
  const from = vi.fn((table: string) => ({
    insert,
    upsert,
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data:
            (table === "members" && opts.vinOnMember) || (table === "profiles" && opts.vinOnProfile)
              ? { id: "x" }
              : null,
        }),
      }),
    }),
  }));
  return { from, auth: { admin: { createUser, deleteUser, updateUserById } }, insert, upsert, deleteUser, createUser, updateUserById };
}
const asAdmin = (f: Fake) => f as unknown as Parameters<typeof createAccount>[0];

describe("createAccount", () => {
  it("creates the login with a temporary-password flag, then the profile with that id", async () => {
    const f = fakeAdmin();
    const r = await createAccount(asAdmin(f), {
      email: "a@b.dev",
      profile: { role: "state_admin", full_name: "Ada", partner_id: "p1" },
    });
    expect(r).toMatchObject({ ok: true, userId: "u1" });
    expect(f.createUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: "a@b.dev", email_confirm: true, app_metadata: expect.anything() }),
    );
    expect(f.insert).toHaveBeenCalledWith(expect.objectContaining({ id: "u1", partner_id: "p1", role: "state_admin" }));
  });

  it("deletes the login when the profile insert fails, and passes the error on", async () => {
    const f = fakeAdmin({ profileError: { code: "23514", message: "partner X is inactive" } });
    const r = await createAccount(asAdmin(f), {
      email: "a@b.dev",
      profile: { role: "member", full_name: "Ada", partner_id: null },
    });
    expect(r).toMatchObject({ ok: false, reason: "profile_failed", error: { code: "23514" } });
    expect(f.deleteUser).toHaveBeenCalledWith("u1");
  });

  it("reports a taken email without touching profiles", async () => {
    const f = fakeAdmin({ createUser: { data: { user: null }, error: { message: "User already registered" } } });
    const r = await createAccount(asAdmin(f), {
      email: "a@b.dev",
      profile: { role: "member", full_name: "Ada", partner_id: null },
    });
    expect(r).toMatchObject({ ok: false, reason: "email_taken" });
    expect(f.insert).not.toHaveBeenCalled();
  });

  it("requires partner_id to be stated, even as null", () => {
    // @ts-expect-error partner_id is required so a caller cannot forget the partition (F6)
    const profile: Parameters<typeof createAccount>[1]["profile"] = { role: "member", full_name: "Ada" };
    expect(profile).toBeTruthy();
  });
});

describe("claimVin", () => {
  it("refuses an invalid card", async () => {
    expect(await claimVin(asAdmin(fakeAdmin()), "nope")).toEqual({ ok: false, reason: "invalid" });
  });

  it("refuses a card already on a member or a profile, before saving anything", async () => {
    for (const opts of [{ vinOnMember: true }, { vinOnProfile: true }]) {
      const f = fakeAdmin(opts);
      expect(await claimVin(asAdmin(f), "90F5B05EEB1234567A")).toEqual({ ok: false, reason: "taken" });
      expect(f.upsert).not.toHaveBeenCalled();
    }
  });

  it("saves a free card normalised", async () => {
    const f = fakeAdmin();
    expect(await claimVin(asAdmin(f), "90f5b-05eeb-1234567a")).toEqual({ ok: true, vin: "90F5B05EEB1234567A" });
    expect(f.upsert).toHaveBeenCalledWith({ vin: "90F5B05EEB1234567A" }, { onConflict: "vin" });
  });
});

describe("resetToTemporaryPassword", () => {
  it("returns the new password, or null when Auth refuses", async () => {
    const f = fakeAdmin();
    expect(typeof (await resetToTemporaryPassword(asAdmin(f), "u1"))).toBe("string");
    f.updateUserById.mockResolvedValueOnce({ error: { message: "no" } } as never);
    expect(await resetToTemporaryPassword(asAdmin(f), "u1")).toBeNull();
  });
});
