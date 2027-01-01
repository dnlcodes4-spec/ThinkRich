import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CallerProfile } from "@/lib/auth/caller";
import { CoordinatorHome } from "./coordinator-home";
import { LeaderHome } from "./leader-home";
import { MemberHome } from "./member-home";

// The homes read through a small in-memory stand-in for the database, so each
// role's figures can be checked against known rows.
type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  rpc: {} as Record<string, unknown>,
  failing: new Set<string>(),
  partnerKind: "community" as "community" | "political",
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/partner", () => ({
  getCallerPartner: async () => ({ state: "active", kind: db.partnerKind }),
}));
vi.mock("@/components/pwa/install-prompt", () => ({ InstallPrompt: () => null }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      const tests: ((r: Row) => boolean)[] = [];
      const settle = (one: boolean) => {
        const rows = (db.tables[table] ?? []).filter((r) => tests.every((t) => t(r)));
        if (db.failing.has(table)) return { data: null, count: null, error: { code: "XX000" } };
        return { data: one ? (rows[0] ?? null) : rows, count: rows.length, error: null };
      };
      const where = (t: (r: Row) => boolean) => (tests.push(t), query);
      const query = {
        select: () => query,
        order: () => query,
        limit: () => query,
        gte: (c: string, v: string) => where((r) => String(r[c]) >= v),
        eq: (c: string, v: unknown) => where((r) => r[c] === v),
        neq: (c: string, v: unknown) => where((r) => r[c] !== v),
        is: (c: string, v: unknown) => where((r) => (r[c] ?? null) === v),
        // Only the one shape the homes use: no login, or not this login.
        or: (v: string) => {
          const id = v.match(/^user_id\.is\.null,user_id\.neq\.(.+)$/)?.[1];
          if (!id) throw new Error(`unexpected filter: ${v}`);
          return where((r) => r.user_id == null || r.user_id !== id);
        },
        maybeSingle: async () => settle(true),
        then: (done: (v: unknown) => unknown) => Promise.resolve(settle(false)).then(done),
      };
      return query;
    },
    rpc: async (name: string) =>
      db.failing.has(name) ? { data: null, error: { code: "XX000" } } : { data: db.rpc[name] ?? null, error: null },
  }),
}));

const person = (id: string, more: Row = {}): Row => ({
  id,
  full_name: `Person ${id}`,
  membership_number: `TWM-${id}`,
  status: "active",
  created_at: new Date().toISOString(),
  email: null,
  user_id: null,
  registered_by: "me",
  ...more,
});
const as = (role: string) => ({ id: "me", role, ward_id: "w" }) as unknown as CallerProfile;
const coordinator = async (role: string) =>
  render(await CoordinatorHome({ profile: as(role), firstName: "Grace" }));

beforeEach(() => {
  db.tables = { members: [], change_requests: [], wards: [{ id: "w", name: "Oregun" }] };
  db.rpc = { movement_total_in_scope: 1 };
  db.failing.clear();
  db.partnerKind = "community";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("coordinator home", () => {
  it("does not tell a coordinator they cannot sign in because their membership has no email", async () => {
    db.tables.members = [person("own", { user_id: "me" })];
    await coordinator("ward_admin");
    expect(screen.queryByText(/no email/)).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("1 person in Oregun ward");
  });

  it("counts voters who need an email before they can sign in", async () => {
    db.tables.members = [person("own", { user_id: "me" }), person("a"), person("b", { email: "b@example.com" })];
    await coordinator("ward_admin");
    expect(screen.getByText("1 voter has no email")).toBeInTheDocument();
  });

  it.each(["community", "political"] as const)("starts a new %s partner at 0, not at their own account", async (kind) => {
    db.partnerKind = kind;
    await coordinator("partner_admin");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("0 people brought in");
  });

  it("says so when figures could not be read", async () => {
    db.failing.add("change_requests");
    await coordinator("ward_admin");
    expect(screen.getByText("Some figures could not be loaded")).toBeInTheDocument();
  });

  it("says nothing about loading when everything was read", async () => {
    await coordinator("ward_admin");
    expect(screen.queryByText(/could not be loaded/)).toBeNull();
  });
});

describe("leader home", () => {
  it("does not count a leader's own membership towards their first ten, and counts paused voters", async () => {
    db.tables.members = [person("own", { user_id: "me" }), person("a"), person("b", { user_id: "u", status: "frozen" }), person("c", { status: "deleted" })];
    db.tables.leader_kym_codes = [];
    render(await LeaderHome({ userId: "me", firstName: "Grace" }));
    expect(screen.getAllByRole("link", { name: "See all 2" })).not.toHaveLength(0);
    expect(screen.queryByText("Person own")).not.toBeInTheDocument();
    expect(screen.getAllByText("Person a")).not.toHaveLength(0);
  });

  it("says so when the leader code could not be read", async () => {
    db.failing.add("leader_kym_codes");
    render(await LeaderHome({ userId: "me", firstName: "Grace" }));
    expect(screen.getByText("Some figures could not be loaded")).toBeInTheDocument();
  });
});

describe("member home", () => {
  it("does not call a missing membership a failed load", async () => {
    render(await MemberHome({ userId: "me", firstName: "Musa" }));
    expect(screen.getByText("There is no membership on this account yet.")).toBeInTheDocument();
    expect(screen.queryByText(/could not be loaded/)).toBeNull();
  });

  it("says when the membership could not be read", async () => {
    db.failing.add("members");
    render(await MemberHome({ userId: "me", firstName: "Musa" }));
    expect(screen.getByText(/Your membership could not be loaded/)).toBeInTheDocument();
  });
});
