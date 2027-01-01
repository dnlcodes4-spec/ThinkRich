import { beforeEach, describe, expect, it, vi } from "vitest";

// Changing a role under the caller's own credentials. The database is the
// control; what is tested here is what is sent to it, and that each of its
// refusals is said instead of passing for a success.

const ID = "22222222-2222-4222-8222-222222222222";
const WARD = "33333333-3333-4333-8333-333333333333";
const UNIT = "44444444-4444-4444-8444-444444444444";

const db = vi.hoisted(() => ({
  person: null as Record<string, unknown> | null,
  own: null as Record<string, unknown> | null,
  /** "ward id:lga it is in" for every place that exists. */
  places: [] as string[],
  result: { data: [{ id: "x" }], error: null } as { data: unknown[] | null; error: { message: string; code?: string } | null },
  patch: null as Record<string, unknown> | null,
}));
const open = vi.hoisted(() => vi.fn());
const held = vi.hoisted(() => vi.fn());
const me = vi.hoisted(() => ({ role: "state_admin" }));

vi.mock("@/lib/auth/caller", () => ({ callerForAction: async () => ({ ok: true, user: { id: "me" }, profile: me }) }));
vi.mock("@/lib/activity", () => ({ logActivityAs: vi.fn() }));
vi.mock("@/lib/states", () => ({ openStateFor: open }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => ({
      update: (patch: Record<string, unknown>) => {
        db.patch = patch;
        return { eq: () => ({ select: async () => db.result }) };
      },
      select: (_: string, options?: unknown) => {
        if (options) return { eq: async () => held() };
        const asked: unknown[] = [];
        const query = {
          eq: (_: string, value: unknown) => {
            asked.push(value);
            return query;
          },
          maybeSingle: async () => ({
            error: null,
            data:
              table === "profiles"
                ? db.person
                : table === "members"
                  ? db.own
                  : db.places.includes(asked.join(":"))
                    ? { id: asked[0] }
                    : null,
          }),
        };
        return query;
      },
    }),
  }),
}));

const { changeRole } = await import("./role-actions");
const change = (new_role: string, more: Record<string, string> = {}) => {
  const data = new FormData();
  for (const [k, v] of Object.entries({ profile_id: ID, new_role, ...more })) data.set(k, v);
  return changeRole({ status: "idle" }, data);
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  db.person = { id: ID, full_name: "Sade Williams", role: "lg_admin", status: "active", state_id: "lagos", lga_id: "ikeja", ward_id: null, polling_unit_id: null };
  me.role = "state_admin";
  held.mockReturnValue({ count: 0, error: null });
  db.own = null;
  db.places = [`${WARD}:ikeja`, `${UNIT}:${WARD}`];
  db.result = { data: [{ id: ID }], error: null };
  db.patch = null;
});

describe("changeRole", () => {
  it("asks for the ward, then the polling unit, that a role further down needs", async () => {
    expect(await change("leader")).toMatchObject({ status: "error", fieldErrors: { ward_id: "Choose a ward." } });
    expect(await change("leader", { ward_id: WARD })).toMatchObject({ fieldErrors: { polling_unit_id: "Choose a polling unit." } });
    expect(db.patch).toBeNull();
    expect(await change("leader", { ward_id: WARD, polling_unit_id: UNIT })).toEqual({
      status: "success",
      message: "Sade Williams is now a Leader.",
    });
    expect(db.patch).toEqual({ role: "leader", ward_id: WARD, polling_unit_id: UNIT });
  });

  it("refuses a ward outside their LGA", async () => {
    db.places = [`${WARD}:epe`];
    expect(await change("ward_admin", { ward_id: WARD })).toMatchObject({ fieldErrors: { ward_id: expect.stringContaining("not in their area") } });
    expect(db.patch).toBeNull();
  });

  it("never replaces an area already on record", async () => {
    db.person = { ...db.person, role: "ward_admin", ward_id: "alausa" };
    db.places = [`${UNIT}:alausa`];
    await change("leader", { lga_id: UNIT, ward_id: WARD, polling_unit_id: UNIT });
    expect(db.patch).toEqual({ role: "leader", polling_unit_id: UNIT });
  });

  it("drops the deeper area on the way up", async () => {
    db.person = { ...db.person, role: "leader", ward_id: WARD, polling_unit_id: UNIT };
    expect(await change("lg_admin")).toMatchObject({ message: "Sade Williams is now an LGA Coordinator." });
    expect(db.patch).toEqual({ role: "lg_admin", ward_id: null, polling_unit_id: null });
  });

  it("gives a member the area of their own membership", async () => {
    expect(await change("member")).toMatchObject({ status: "error", message: expect.stringContaining("No membership") });
    db.own = { vin_id: "v", state_id: "lagos", lga_id: "epe", ward_id: "w", polling_unit_id: "u" };
    expect(await change("member")).toMatchObject({ status: "success" });
    expect(db.patch).toEqual({ role: "member", state_id: "lagos", lga_id: "epe", ward_id: "w", polling_unit_id: "u" });
  });

  it("does not take a change the policy ignored for a success", async () => {
    db.result = { data: [], error: null };
    expect(await change("state_admin")).toMatchObject({ status: "error" });
    expect(await change("ward_admin", { ward_id: WARD })).toMatchObject({ status: "error", message: expect.stringContaining("refused") });
    expect(open).not.toHaveBeenCalled();
  });

  it("says who still holds voters, and when that is only themselves", async () => {
    db.person = { ...db.person, role: "leader", ward_id: WARD, polling_unit_id: UNIT };
    db.result = { data: null, error: { message: "Cannot change this leader's role while they still hold 7 active member(s)." } };
    expect(await change("lg_admin")).toMatchObject({ message: "Sade Williams still has 7 active voters, so their role cannot change yet." });
    db.own = { registered_by: ID, status: "frozen" };
    expect(await change("lg_admin")).toMatchObject({ message: expect.stringContaining("7 active voters") });
    db.own = { registered_by: ID, status: "active" };
    db.result = { data: null, error: { message: "they still hold 1 active member(s)" } };
    expect(await change("lg_admin")).toMatchObject({ message: expect.stringContaining("own membership") });
  });

  it("wants a role, and one below the caller's", async () => {
    expect(await change("")).toMatchObject({ fieldErrors: { new_role: "Choose a role first." } });
    expect(await change("state_admin")).toMatchObject({ status: "error", message: expect.stringContaining("below your own") });
  });

  it.each([
    ["is paused", () => (db.person = { ...db.person, status: "inactive" }), "Reactivate"],
    ["is their own registrar", () => held.mockReturnValue({ count: 1, error: null }), "own membership"],
    ["has voters", () => held.mockReturnValue({ count: 4, error: null }), "3 voters are registered under"],
    ["cannot be counted", () => held.mockReturnValue({ count: null, error: { code: "x" } }), "Could not check"],
  ])("does not make a member of someone who %s", async (_, arrange, says) => {
    db.own = { registered_by: ID, status: "active", vin_id: "v", state_id: "s", lga_id: "l", ward_id: "w", polling_unit_id: "u" };
    arrange();
    expect(await change("member")).toMatchObject({ status: "error", message: expect.stringContaining(says) });
    expect(db.patch).toBeNull();
  });

  it("opens the state chosen for a new State Coordinator, unless they are paused", async () => {
    me.role = "super_admin";
    db.person = { id: ID, full_name: "A", role: "national_admin", status: "active", state_id: null, lga_id: null, ward_id: null, polling_unit_id: null };
    // A state has nothing above it.
    db.places = [WARD];
    expect(await change("state_admin", { state_id: WARD })).toMatchObject({ status: "success" });
    expect(open).toHaveBeenCalledWith("me", WARD);
    open.mockClear();
    db.person.status = "inactive";
    await change("state_admin", { state_id: WARD });
    expect(open).not.toHaveBeenCalled();
  });
});
