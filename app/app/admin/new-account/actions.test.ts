import { beforeEach, describe, expect, it, vi } from "vitest";

// "Give app access" writes the new profile with the service role, which skips
// profiles_insert (0046). So the partner partition has to be applied here, in the
// same terms as that policy: an account a partner admin creates belongs to the
// partner and stays inside its state ceiling. Two further refusals live ONLY in
// this action, with no RLS behind them: a community partner (no sub-accounts,
// ADR-0018) and a suspended partner (block_inactive_partner_write covers inserts
// carrying its id, but the action refuses before creating a login).
//
// F6 in docs/architecture/reviews/2026-12-15-architecture-review.md: this action
// used to leave partner_id null, so a partner admin's sub-accounts joined the core
// movement and skipped the ceiling.

const PARTNER = "11111111-1111-4111-8111-111111111111";
const LAGOS = "22222222-2222-4222-8222-222222222222";
const OYO = "33333333-3333-4333-8333-333333333333";

const getCaller = vi.fn();
const partnerRow = vi.fn();
const stateLookup = vi.fn();
const lgaLookup = vi.fn();
const createUser = vi.fn();
const deleteUser = vi.fn();
const profileInsert = vi.fn();
const openStateFor = vi.fn();
const canCreateProfile = vi.fn();

vi.mock("@/lib/auth/caller", () => ({ getCaller: () => getCaller() }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (fn: string, args: unknown) => {
      if (fn !== "can_create_profile") throw new Error(`unexpected rpc ${fn}`);
      return canCreateProfile(args);
    },
    from: (table: string) => {
      if (table !== "partners") throw new Error(`unexpected caller table ${table}`);
      return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: partnerRow() }) }) }) };
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  isAdminConfigured: () => true,
  ADMIN_NOT_CONFIGURED: "not configured",
  createAdminClient: () => ({
    auth: { admin: { createUser, deleteUser } },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => {
            if (table === "states") return { data: stateLookup() };
            if (table === "lgas") return { data: lgaLookup() };
            if (table === "members" || table === "profiles") return { data: null };
            throw new Error(`unexpected admin select on ${table}`);
          },
        }),
      }),
      upsert: async () => ({ error: null }),
      insert: async (row: unknown) => {
        if (table !== "profiles") throw new Error(`unexpected admin insert on ${table}`);
        return profileInsert(row);
      },
    }),
  }),
}));

vi.mock("@/lib/states", () => ({ openStateFor: (...a: unknown[]) => openStateFor(...a) }));
vi.mock("@/lib/activity", () => ({ logActivityAs: async () => {} }));

const { createAccount } = await import("./actions");

function caller(profile: Record<string, unknown>) {
  return {
    status: "ok",
    user: { id: "caller-id" },
    profile: {
      id: "caller-id",
      full_name: "Caller",
      state_id: null,
      lga_id: null,
      ward_id: null,
      polling_unit_id: null,
      partner_id: null,
      vin_id: null,
      status: "active",
      ...profile,
    },
  };
}

function form(stateId: string, role = "state_admin", inState = OYO) {
  const fd = new FormData();
  fd.set("full_name", "Ada Okafor");
  fd.set("email", "ada@example.com");
  fd.set("vin", "90F5B1E2D3C4A5B6789");
  fd.set("phone", "08031234567");
  fd.set("target_role", role);
  if (role === "lg_admin") fd.set("lga_id", stateId);
  fd.set("state_id", role === "lg_admin" ? inState : stateId);
  return fd;
}

const idle = { status: "idle" as const };

beforeEach(() => {
  vi.clearAllMocks();
  stateLookup.mockReturnValue({ id: LAGOS });
  createUser.mockResolvedValue({ data: { user: { id: "new-user" } }, error: null });
  profileInsert.mockResolvedValue({ error: null });
  canCreateProfile.mockResolvedValue({ data: true, error: null });
});

// The profile is written with the service role, so the database's own
// profiles_insert predicate is asked first (can_create_profile, 0069).
describe("createAccount: area check asked of the database", () => {
  it("asks with the proposed row: role, path and the caller's partner", async () => {
    getCaller.mockResolvedValue(caller({ role: "partner_admin", partner_id: PARTNER }));
    partnerRow.mockReturnValue({ kind: "political", status: "active", scope_state_id: LAGOS });

    await createAccount(idle, form(LAGOS));

    expect(canCreateProfile).toHaveBeenCalledWith({ p_role: "state_admin", p_state: LAGOS, p_partner: PARTNER });
  });

  it("refuses, and creates no login, when the database says no", async () => {
    getCaller.mockResolvedValue(caller({ role: "national_admin" }));
    canCreateProfile.mockResolvedValue({ data: false, error: null });

    const result = await createAccount(idle, form(LAGOS));

    expect(result).toMatchObject({ status: "error", message: "That area is outside your own." });
    expect(createUser).not.toHaveBeenCalled();
    expect(profileInsert).not.toHaveBeenCalled();
  });

  it("refuses, and creates no login, when the check itself fails", async () => {
    getCaller.mockResolvedValue(caller({ role: "national_admin" }));
    canCreateProfile.mockResolvedValue({ data: null, error: { code: "PGRST000" } });

    const result = await createAccount(idle, form(LAGOS));

    expect(result.status).toBe("error");
    expect(createUser).not.toHaveBeenCalled();
  });
});

describe("createAccount: partner partition", () => {
  it("stamps the partner admin's partner_id on the new account", async () => {
    getCaller.mockResolvedValue(caller({ role: "partner_admin", partner_id: PARTNER }));
    partnerRow.mockReturnValue({ kind: "political", status: "active", scope_state_id: LAGOS });

    const result = await createAccount(idle, form(LAGOS));

    expect(result.status).toBe("success");
    expect(profileInsert).toHaveBeenCalledWith(
      expect.objectContaining({ role: "state_admin", state_id: LAGOS, partner_id: PARTNER }),
    );
  });

  it("keeps a core admin's accounts in the core movement (partner_id null)", async () => {
    getCaller.mockResolvedValue(caller({ role: "national_admin" }));

    const result = await createAccount(idle, form(LAGOS));

    expect(result.status).toBe("success");
    expect(profileInsert).toHaveBeenCalledWith(expect.objectContaining({ partner_id: null }));
    expect(partnerRow).not.toHaveBeenCalled();
  });

  it("refuses a state outside the partner's ceiling before creating a login", async () => {
    getCaller.mockResolvedValue(caller({ role: "partner_admin", partner_id: PARTNER }));
    partnerRow.mockReturnValue({ kind: "political", status: "active", scope_state_id: LAGOS });
    stateLookup.mockReturnValue({ id: OYO });

    const result = await createAccount(idle, form(OYO));

    expect(result.status).toBe("error");
    expect(result.message).toMatch(/outside your organisation/i);
    expect(createUser).not.toHaveBeenCalled();
  });

  it("applies the ceiling to lower roles too, using the state the LGA belongs to", async () => {
    getCaller.mockResolvedValue(caller({ role: "partner_admin", partner_id: PARTNER }));
    partnerRow.mockReturnValue({ kind: "political", status: "active", scope_state_id: LAGOS });
    const LGA_IN_OYO = "44444444-4444-4444-8444-444444444444";
    lgaLookup.mockReturnValue({ id: LGA_IN_OYO, state_id: OYO });

    const result = await createAccount(idle, form(LGA_IN_OYO, "lg_admin"));

    expect(result.message).toMatch(/outside your organisation/i);
    expect(createUser).not.toHaveBeenCalled();
  });

  it("lets a nationwide partner pick any state, still inside the partition", async () => {
    getCaller.mockResolvedValue(caller({ role: "partner_admin", partner_id: PARTNER }));
    partnerRow.mockReturnValue({ kind: "political", status: "active", scope_state_id: null });
    stateLookup.mockReturnValue({ id: OYO });

    const result = await createAccount(idle, form(OYO));

    expect(result.status).toBe("success");
    expect(profileInsert).toHaveBeenCalledWith(expect.objectContaining({ partner_id: PARTNER }));
  });

  it("refuses a community partner: they have no sub-accounts", async () => {
    getCaller.mockResolvedValue(caller({ role: "partner_admin", partner_id: PARTNER }));
    partnerRow.mockReturnValue({ kind: "community", status: "active", scope_state_id: null });

    const result = await createAccount(idle, form(LAGOS));

    expect(result.message).toMatch(/sub-accounts/i);
    expect(createUser).not.toHaveBeenCalled();
  });

  it("refuses a suspended partner", async () => {
    getCaller.mockResolvedValue(caller({ role: "partner_admin", partner_id: PARTNER }));
    partnerRow.mockReturnValue({ kind: "political", status: "inactive", scope_state_id: LAGOS });

    const result = await createAccount(idle, form(LAGOS));

    expect(result.message).toMatch(/suspended/i);
    expect(createUser).not.toHaveBeenCalled();
  });

  it("refuses when the partner record cannot be read, instead of falling back to core", async () => {
    getCaller.mockResolvedValue(caller({ role: "partner_admin", partner_id: PARTNER }));
    partnerRow.mockReturnValue(null);

    const result = await createAccount(idle, form(LAGOS));

    expect(result.message).toMatch(/could not load your organisation/i);
    expect(createUser).not.toHaveBeenCalled();
  });

  it("returns an error state, not a role, when the caller lookup fails", async () => {
    getCaller.mockResolvedValue({ status: "error", stage: "profile", code: "PGRST303" });

    const result = await createAccount(idle, form(LAGOS));

    expect(result.status).toBe("error");
    expect(result.message).not.toMatch(/cannot create/i);
    expect(createUser).not.toHaveBeenCalled();
  });
});

// Role, area and details are on one page, so one answer has to cover all of it.
describe("createAccount: what is wrong is said at once", () => {
  const send = (fields: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    return createAccount(idle, fd);
  };

  it("names every empty box, the role included", async () => {
    getCaller.mockResolvedValue(caller({ role: "national_admin" }));
    const result = await send({});
    expect(Object.keys(result.fieldErrors ?? {}).sort()).toEqual(["email", "full_name", "phone", "target_role", "vin"]);
    expect(createUser).not.toHaveBeenCalled();
  });

  it("asks for the widest place still to choose, together with the rest", async () => {
    getCaller.mockResolvedValue(caller({ role: "state_admin", state_id: LAGOS }));
    const none = await send({ target_role: "leader", state_id: LAGOS });
    expect(none.fieldErrors).toMatchObject({ lga_id: "Choose an LGA.", full_name: expect.any(String) });
    expect(none.fieldErrors).not.toHaveProperty("ward_id");
    const some = await send({ target_role: "leader", state_id: LAGOS, lga_id: OYO, ward_id: OYO });
    expect(some.fieldErrors).toHaveProperty("polling_unit_id", "Choose a polling unit.");
  });

  it("refuses places that do not belong together, before any login", async () => {
    getCaller.mockResolvedValue(caller({ role: "national_admin" }));
    lgaLookup.mockReturnValue({ id: PARTNER, state_id: OYO });
    const result = await createAccount(idle, form(PARTNER, "lg_admin", LAGOS));
    expect(result.message).toMatch(/do not belong together/);
    expect(createUser).not.toHaveBeenCalled();
    expect((await createAccount(idle, form(PARTNER, "lg_admin", OYO))).status).toBe("success");
  });

  it("does not take a polling unit without the places above it", async () => {
    getCaller.mockResolvedValue(caller({ role: "national_admin" }));
    const result = await send({ target_role: "leader", state_id: LAGOS, lga_id: OYO, polling_unit_id: PARTNER });
    expect(result.fieldErrors).toHaveProperty("ward_id", "Choose a ward.");
  });

  it("says a wrong card number and a wrong phone number together", async () => {
    getCaller.mockResolvedValue(caller({ role: "national_admin" }));
    const fd = form(LAGOS);
    fd.set("vin", "123");
    fd.set("phone", "12");
    expect(Object.keys((await createAccount(idle, fd)).fieldErrors ?? {}).sort()).toEqual(["phone", "vin"]);
  });

  it("refuses a role above the caller, and a partner's admin, before any login", async () => {
    getCaller.mockResolvedValue(caller({ role: "state_admin", state_id: LAGOS }));
    expect((await createAccount(idle, form(LAGOS, "national_admin"))).message).toMatch(/cannot create that kind/);
    getCaller.mockResolvedValue(caller({ role: "super_admin" }));
    expect((await createAccount(idle, form(LAGOS, "partner_admin"))).message).toMatch(/under Partners/);
    expect(createUser).not.toHaveBeenCalled();
  });
});
