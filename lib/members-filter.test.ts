import { describe, expect, it } from "vitest";
import { applyMemberListFilters, hasActiveMemberFilters, parseMemberListFilters } from "./members-filter";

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
  return { calls, active: hasActiveMemberFilters(f) };
};

describe("quick filters on the voters list", () => {
  it("finds voters with no login, leaving out removed ones", () => {
    expect(run("no-login")).toEqual({ calls: ["is(user_id,)", "neq(status,deleted)"], active: true });
  });
  it("finds voters who need an email, not staff who already sign in", () => {
    expect(run("no-email").calls).toEqual(["is(email,)", "is(user_id,)", "neq(status,deleted)"]);
  });
  it("ignores an unknown filter", () => {
    expect(run("nonsense")).toEqual({ calls: [], active: false });
  });
});
