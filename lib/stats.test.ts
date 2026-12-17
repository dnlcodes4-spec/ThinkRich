import { describe, expect, it } from "vitest";
import { growthSeries, statsOverviewSchema } from "./stats";

const sample = {
  as_of: "2026-12-17T12:00:00+00:00",
  total: 5,
  active: 4,
  new30: 4,
  prior: 1,
  weekly: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 3],
  by_role: { leader: 1, state_admin: 1 },
  base_voters: 3,
  breakdown: [{ name: "Ikeja", count: 3 }],
  health: { active: 2, frozen: 1, deleted: 1 },
  gender: { male: 1, female: 1, unknown: 1 },
};

describe("statsOverviewSchema", () => {
  it("accepts what stats_overview() returns", () => {
    expect(statsOverviewSchema.parse(sample)).toEqual(sample);
  });

  it("refuses a result that is not 12 weeks, an unknown role, or a bad timestamp", () => {
    expect(statsOverviewSchema.safeParse({ ...sample, weekly: [1, 2] }).success).toBe(false);
    expect(statsOverviewSchema.safeParse({ ...sample, by_role: { owner: 1 } }).success).toBe(false);
    expect(statsOverviewSchema.safeParse({ ...sample, as_of: "yesterday" }).success).toBe(false);
  });
});

describe("growthSeries", () => {
  it("runs the cumulative series on from everyone who joined earlier", () => {
    const { cumSeries } = growthSeries(sample.weekly, sample.prior, Date.parse(sample.as_of));
    expect(cumSeries).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 5]);
    expect(cumSeries.at(-1)).toBe(sample.total);
  });

  it("labels each week by the date it ends, the newest being as_of", () => {
    const { weeks } = growthSeries(sample.weekly, sample.prior, Date.parse(sample.as_of));
    expect(weeks).toHaveLength(12);
    expect(weeks.at(-1)).toEqual({ label: "17 Dec", count: 3 });
    expect(weeks.at(-2)?.label).toBe("10 Dec");
    expect(weeks[0].label).toBe("1 Oct");
  });
});
