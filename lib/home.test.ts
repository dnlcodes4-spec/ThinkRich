import { describe, expect, it } from "vitest";
import { cannotSignInDetail, counted, joinedLine, leaderHeadline } from "./home";
import { dayMonth, daysAgo, shortDate } from "./dates";

describe("home page words", () => {
  it("counts in plain words, in full", () => {
    expect(counted(1, "person", "people")).toBe("1 person");
    expect(counted(4218, "person", "people")).toBe("4,218 people");
    expect(joinedLine(0)).toBe("No one has joined in the last 30 days.");
    expect(joinedLine(171)).toBe("171 joined in the last 30 days.");
  });

  it("treats ten as a first goal, not a limit", () => {
    expect(leaderHeadline(0, "Grace").title).toBe("0 of 10 voters registered");
    expect(leaderHeadline(7, "Grace").sub).toBe("3 more to reach your first ten. You can keep going after that.");
    expect(leaderHeadline(10, "Grace")).toEqual({
      title: "10 voters registered",
      sub: "Congratulations, Grace. You have reached your first ten, and there is no limit.",
    });
    expect(leaderHeadline(12, "").sub).toBe("Congratulations. You are past your first ten, and there is no limit.");
  });

  it("says what each voter needs before they can sign in", () => {
    expect(cannotSignInDetail(2, 1)).toBe("1 needs a login, 1 needs an email");
    expect(cannotSignInDetail(3, 0)).toBe("3 need a login");
    expect(cannotSignInDetail(1, 1)).toBe("1 needs an email");
  });
});

describe("dates", () => {
  it("uses the day in Nigeria, not the server's", () => {
    expect(shortDate("2026-12-30T23:30:00Z")).toBe("31 Dec 2026");
    expect(dayMonth("2026-12-30T23:30:00Z")).toBe("31 Dec");
  });
  it("counts days back from a moment", () => {
    expect(daysAgo(30, Date.parse("2026-12-31T09:00:00Z"))).toBe("2026-12-01T09:00:00.000Z");
  });
});
