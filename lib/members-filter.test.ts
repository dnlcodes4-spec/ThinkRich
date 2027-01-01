import { describe, expect, it } from "vitest";
import { activeMemberFilters, applyMemberListFilters, parseMemberListFilters, rosterLine } from "./members-filter";

/** Records the calls a filter makes on the query builder. */
function recorder() {
  const calls: string[] = [];
  const q: unknown = new Proxy({}, { get: (_, name) => (...args: unknown[]) => (calls.push(`${String(name)}(${args.join()})`), q) });
  return { q, calls };
}
const run = (filter?: string, status?: string) => {
  const { q, calls } = recorder();
  const f = parseMemberListFilters({ filter, status }, {});
  applyMemberListFilters(q, f);
  return { calls, active: activeMemberFilters(f, {}) };
};

describe("quick filters on the voters list", () => {
  it("finds voters with no login, leaving out removed ones", () => {
    expect(run("no-login")).toEqual({ calls: ["is(user_id,)", "neq(status,deleted)"], active: 1 });
  });
  it("finds voters who need an email, not staff who already sign in", () => {
    expect(run("no-email").calls).toEqual(["is(email,)", "is(user_id,)", "neq(status,deleted)"]);
  });
  it("ignores an unknown filter", () => {
    expect(run("nonsense")).toEqual({ calls: [], active: 0 });
  });
  it("keeps the status when a quick filter is on too", () => {
    expect(run("no-login", "frozen").calls).toEqual(["eq(status,frozen)", "is(user_id,)", "neq(status,deleted)"]);
  });
  it("does not count the caller's own area as a filter", () => {
    const mine = { state_id: "s", lga_id: "l" };
    expect(activeMemberFilters(parseMemberListFilters({}, mine), mine)).toBe(0);
    expect(activeMemberFilters(parseMemberListFilters({ ward: "w", q: "Ada" }, mine), mine)).toBe(2);
  });
});

describe("the line under the heading", () => {
  it("says what the records are", () => {
    expect(rosterLine({ active: 4102, paused: 71, removed: 38 }, "voter")).toBe(
      "4,211 records: 4,102 active, 71 paused, 38 removed.",
    );
  });
  it("names a leader's area, and never counts a removed person as a voter", () => {
    const place = "Oregun, Ikeja, Lagos";
    expect(rosterLine({ active: 6, paused: 1, removed: 0 }, "voter", place)).toBe(
      "7 voters in Oregun, Ikeja, Lagos. 6 active, 1 paused.",
    );
    expect(rosterLine({ active: 1, paused: 0, removed: 1 }, "voter", place)).toBe("2 records: 1 active, 1 removed.");
    expect(rosterLine({ active: 0, paused: 0, removed: 0 }, "voter", place)).toBe("No voters in Oregun, Ikeja, Lagos yet.");
  });
  it("leaves out what there is none of", () => {
    expect(rosterLine({ active: 1, paused: 0, removed: 0 }, "member")).toBe("1 member: 1 active.");
  });
});
