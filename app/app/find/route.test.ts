import { beforeEach, describe, expect, it, vi } from "vitest";

type Call = { table: string; steps: [string, unknown[]][] };
const calls: Call[] = [];
let rows: Record<string, { data: unknown; error: unknown }>;

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from(table: string) {
      const call: Call = { table, steps: [] };
      calls.push(call);
      const chain: unknown = new Proxy(
        {},
        {
          get: (_, step: string) =>
            step === "then"
              ? (done: (v: unknown) => void) => done(rows[table])
              : (...args: unknown[]) => (call.steps.push([step, args]), chain),
        },
      );
      return chain;
    },
  }),
}));
const getCaller = vi.fn();
const getCallerPartner = vi.fn();
vi.mock("@/lib/auth/caller", () => ({ getCaller: () => getCaller() }));
vi.mock("@/lib/auth/partner", () => ({ getCallerPartner: () => getCallerPartner() }));

import { POST } from "./route";

const ask = (body: unknown) =>
  POST(new Request("http://localhost/app/find", { method: "POST", body: JSON.stringify(body) }));
const as = (role: string) => getCaller.mockResolvedValue({ status: "ok", profile: { role } });
const step = (table: string, name: string) =>
  calls.find((c) => c.table === table)?.steps.filter(([s]) => s === name).map(([, a]) => a);

beforeEach(() => {
  calls.length = 0;
  rows = {
    members: {
      data: [
        {
          id: "m1",
          full_name: "Adeyemi Bola",
          membership_number: "TWM-LA-IKJ-000118",
          status: "active",
          wards: { name: "Alausa" },
          lgas: { name: "Ikeja" },
          states: { name: "Lagos" },
        },
      ],
      error: null,
    },
    profiles: {
      data: [{ id: "p1", full_name: "Adeyinka Bello", role: "lg_admin", lgas: { name: "Surulere" }, states: { name: "Lagos" } }],
      error: null,
    },
  };
  as("state_admin");
  getCallerPartner.mockResolvedValue({ state: "none" });
});

describe("POST /app/find", () => {
  it("returns voters and the team below the caller", async () => {
    const res = await ask({ q: "Adey" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      voters: [
        { id: "m1", name: "Adeyemi Bola", number: "TWM-LA-IKJ-000118", place: "Alausa, Ikeja, Lagos", status: "active" },
      ],
      team: [
        {
          id: "p1",
          name: "Adeyinka Bello",
          detail: "LGA Coordinator, Surulere, Lagos",
          href: "/app/admin/team?level=lg_admin&q=Adeyinka+Bello",
        },
      ],
    });
    expect(step("members", "neq")).toEqual([["status", "deleted"]]);
    const [[, roles]] = step("profiles", "in") as [string, string[]][];
    expect(roles).toContain("lg_admin");
    expect(roles).not.toContain("state_admin");
    expect(roles).not.toContain("super_admin");
  });

  it.each(["member", "leader"])("refuses a %s without querying", async (role) => {
    as(role);
    expect((await ask({ q: "Adey" })).status).toBe(403);
    expect(calls).toEqual([]);
  });

  it("refuses someone signed out, and a suspended or unreadable partner", async () => {
    getCaller.mockResolvedValue({ status: "signed_out" });
    expect((await ask({ q: "Adey" })).status).toBe(401);
    as("partner_admin");
    for (const partner of [{ state: "suspended", kind: "political" }, { state: "unknown" }]) {
      getCallerPartner.mockResolvedValue(partner);
      expect((await ask({ q: "Adey" })).status).toBe(403);
    }
    expect(calls).toEqual([]);
  });

  it("gives a community partner members only", async () => {
    as("partner_admin");
    getCallerPartner.mockResolvedValue({ state: "active", kind: "community" });
    expect((await (await ask({ q: "Adey" })).json()).team).toEqual([]);
    expect(calls.map((c) => c.table)).toEqual(["members"]);
  });

  it("rejects bad input and does not search for one letter", async () => {
    expect((await ask({ q: 5 })).status).toBe(400);
    expect((await ask({ q: "x".repeat(201) })).status).toBe(400);
    expect(await (await ask({ q: "a" })).json()).toEqual({ voters: [], team: [] });
    expect(calls).toEqual([]);
  });

  it("says search failed rather than showing no one", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    rows.members = { data: null, error: { code: "57014" } };
    const res = await ask({ q: "Adey" });
    expect(res.status).toBe(503);
    expect(await res.json()).toHaveProperty("error");
    expect(log.mock.calls.flat().join()).not.toContain("Adey");
    log.mockRestore();
  });
});
