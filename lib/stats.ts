import { z } from "zod";
import { Constants } from "@/lib/database.types";

// The /app/stats figures, counted in the database by stats_overview() (0068)
// under the caller's RLS. This module only checks the shape it returns and
// turns the weekly counts into the chart series.

export const STATS_WEEKS = 12;
const MS_WEEK = 7 * 24 * 60 * 60 * 1000;

export type StatsLevel = "state" | "lga" | "ward" | "polling_unit";

const count = z.number().int().nonnegative();

export const statsOverviewSchema = z.object({
  /** The database's now(): the instant the weeks were counted back from. */
  as_of: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "as_of is not a timestamp"),
  total: count,
  active: count,
  new30: count,
  prior: count,
  weekly: z.array(count).length(STATS_WEEKS),
  by_role: z.partialRecord(z.enum(Constants.public.Enums.user_role), count),
  base_voters: count,
  breakdown: z.array(z.object({ name: z.string(), count })),
  health: z.object({ active: count, frozen: count, deleted: count }),
  gender: z.object({ male: count, female: count, unknown: count }),
});

export type StatsOverview = z.infer<typeof statsOverviewSchema>;

/**
 * The growth chart's series from the database's weekly buckets (index 0 is
 * the oldest of the last 12 weeks). Labels are the date each bucket ends,
 * counted back from `now`, as the page did when it bucketed in memory.
 */
export function growthSeries(
  weekly: number[],
  prior: number,
  now: number,
): { weeks: { label: string; count: number }[]; cumSeries: number[] } {
  const weeks = weekly.map((n, i) => ({
    label: new Date(now - (weekly.length - 1 - i) * MS_WEEK).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    }),
    count: n,
  }));
  const cumSeries: number[] = [];
  let running = prior;
  for (const n of weekly) {
    running += n;
    cumSeries.push(running);
  }
  return { weeks, cumSeries };
}
