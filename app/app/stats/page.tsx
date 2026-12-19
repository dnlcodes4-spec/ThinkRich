import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireCaller } from "@/lib/auth/caller";
import type { Database } from "@/lib/database.types";
import { isNationalTier } from "@/lib/terms";
import { growthSeries, statsOverviewSchema, type StatsLevel } from "@/lib/stats";
import { GrowthChart, TierLadder, DistributionBars, SegmentedBar, Sparkline, MiniMeter } from "@/components/stats/charts";

export const metadata: Metadata = {
  title: "Statistics",
  robots: { index: false, follow: false },
};

type Role = Database["public"]["Enums"]["user_role"];

const pct = (value: number, total: number) => (total > 0 ? Math.round((value / total) * 100) : 0);

// The geographic breakdown is the level directly below the caller. Leaders and
// unit coordinators have no sub-level, so they get totals + growth only.
const BREAKDOWN: Partial<Record<Role, { level: StatsLevel; label: string }>> = {
  national_admin: { level: "state", label: "By state" },
  super_admin: { level: "state", label: "By state" },
  state_admin: { level: "lga", label: "By LGA" },
  lg_admin: { level: "ward", label: "By ward" },
  ward_admin: { level: "polling_unit", label: "By polling unit" },
};

// Movement makeup, senior tier first. Gold = the owner, navy shades = the admin
// hierarchy, green = the grassroots (leaders and the voters they bring in), so
// the ladder reads as a structure, not a random spread. Short tier names keep
// the rows tidy; the card title supplies the context.
const TIER_STYLE: { role: Role; short: string; color: string }[] = [
  { role: "super_admin", short: "Super Admin", color: "var(--color-gold-700)" },
  { role: "national_admin", short: "National", color: "var(--color-navy-800)" },
  { role: "state_admin", short: "State", color: "var(--color-navy-600)" },
  { role: "lg_admin", short: "LGA", color: "var(--color-navy-500)" },
  { role: "ward_admin", short: "Ward", color: "var(--color-navy-400)" },
  { role: "unit_coordinator", short: "Unit", color: "var(--color-navy-300)" },
  { role: "leader", short: "Leaders", color: "var(--color-green-600)" },
];

const LEADER_CAP = 10;

// Every figure is counted in the database by stats_overview() (0068) under the
// caller's RLS, so scope needs no app logic and no row limit applies.
export default async function StatsPage() {
  const supabase = await createClient();
  const { profile } = await requireCaller();

  if (profile.role === "member") {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-6 py-16">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Statistics</h1>
        <p className="text-sm text-muted">This area is for leaders and admins.</p>
        <Link href="/app" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline lg:min-h-0">
          Back to your area
        </Link>
      </main>
    );
  }

  const role = profile.role as Role;
  const isLeader = role === "leader";

  // CR-0026 / ADR-0018: these breakdowns are RLS-scoped by design. For a
  // national_admin they are core-only once partners exist (0046's partition
  // wall); a national admin's analytics are of the core movement, the
  // super_admin sees the whole picture. Partner members show only in the /app
  // movement headline (movement_member_count()) and to the super_admin.
  //
  // The population ("the movement") is member records that are not removed,
  // plus staff who have not recorded a membership of their own yet: the same
  // formula as the dashboard's headline and map.
  const bd = BREAKDOWN[role];
  const { data: raw, error } = await supabase.rpc("stats_overview", bd ? { p_level: bd.level } : {});
  if (error) {
    console.error(`[stats] stats_overview failed: ${error.code}`);
    throw new Error("Could not load statistics.");
  }
  const stats = statsOverviewSchema.parse(raw);

  const total = stats.total;
  const activeCount = stats.active;
  const leaderCount = stats.by_role.leader ?? 0;
  const new30 = stats.new30;
  const priorTotal = stats.prior;
  const weeklyCounts = stats.weekly;
  const { weeks, cumSeries } = growthSeries(stats.weekly, stats.prior, Date.parse(stats.as_of));

  // --- Movement makeup by tier: every staff profile by role, plus base
  // registered voters (member records not tied to a staff account).
  const composition = [
    ...TIER_STYLE.map((t) => ({ label: t.short, value: stats.by_role[t.role] ?? 0, color: t.color })),
    { label: "Voters", value: stats.base_voters, color: "var(--color-green-300)" },
  ];

  // --- Geographic breakdown (everyone by the level below the caller).
  const breakdown = stats.breakdown;

  // --- Member health + demographics (registered-voter records only; these
  // fields do not exist for staff).
  const health = [
    { label: "Active", value: stats.health.active, color: "var(--color-success)" },
    { label: "Paused", value: stats.health.frozen, color: "var(--color-gold-500)" },
    { label: "Removed", value: stats.health.deleted, color: "var(--color-ink-300)" },
  ];
  // Gender is a registered-voter demographic: it only exists on membership records,
  // so it counts those, not staff. Men and Women always appear (even at 0), so the
  // breakdown visibly counts both; "Not recorded" shows only when a record lacks one.
  const gender = [
    { label: "Men", value: stats.gender.male, color: "var(--color-navy-500)" },
    { label: "Women", value: stats.gender.female, color: "var(--color-gold-600)" },
    ...(stats.gender.unknown > 0
      ? [{ label: "Not recorded", value: stats.gender.unknown, color: "var(--color-ink-200)" }]
      : []),
  ];

  let activeStates: number | null = null;
  if (isNationalTier(role)) {
    const { count } = await supabase.from("states").select("*", { count: "exact", head: true }).eq("is_active", true);
    activeStates = count ?? 0;
  }

  return (
    <main className="app-fade-in mx-auto w-full max-w-4xl flex-1 px-6 py-12">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">Statistics</h1>
      <p className="mt-1 text-sm text-muted">
        {isLeader
          ? "Your members, and how your registrations are growing."
          : "Everyone in your movement, how it is growing, and how it breaks down."}
      </p>

      {/* KPI row */}
      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard label={isLeader ? "Your members" : "Total movement"} value={total.toLocaleString()}>
          <Sparkline data={cumSeries} color="var(--color-navy-600)" id="total" />
        </KpiCard>
        <KpiCard label="Active" value={activeCount.toLocaleString()}>
          <MiniMeter value={activeCount} max={total} color="var(--color-success)" caption={`${pct(activeCount, total)}% of the movement`} />
        </KpiCard>
        <KpiCard label="New in 30 days" value={new30.toLocaleString()}>
          <Sparkline data={weeklyCounts} color="var(--color-gold-600)" id="new" />
        </KpiCard>
        {isLeader ? (
          <KpiCard label="Toward your cap" value={`${Math.min(total, LEADER_CAP)} / ${LEADER_CAP}`}>
            <MiniMeter value={Math.min(total, LEADER_CAP)} max={LEADER_CAP} color="var(--color-gold-600)" caption="max 10 per leader" />
          </KpiCard>
        ) : activeStates !== null ? (
          <KpiCard label="Active states" value={activeStates}>
            <MiniMeter value={activeStates} max={37} color="var(--color-navy-500)" caption="of 37 states open" />
          </KpiCard>
        ) : (
          <KpiCard label="Leaders" value={leaderCount.toLocaleString()}>
            <MiniMeter value={leaderCount} max={total} color="var(--color-green-600)" caption={`${pct(leaderCount, total)}% of the movement`} />
          </KpiCard>
        )}
      </div>

      {/* Growth + makeup */}
      <div className={`mt-6 grid gap-6 ${isLeader ? "" : "lg:grid-cols-5"}`}>
        <Card title="Growth" hint="Movement size over time" className={isLeader ? "" : "lg:col-span-3"}>
          <GrowthChart weeks={weeks} priorTotal={priorTotal} />
        </Card>
        {!isLeader ? (
          <Card title="Movement makeup" hint="Everyone by tier" className="lg:col-span-2">
            <TierLadder rows={composition} />
          </Card>
        ) : null}
      </div>

      {/* Geographic breakdown */}
      {bd ? (
        <Card title={bd.label} hint="Everyone in the movement" className="mt-6">
          {breakdown.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No one registered yet.</p>
          ) : (
            <DistributionBars items={breakdown} />
          )}
        </Card>
      ) : null}

      {/* Member health + demographics (registered voters) */}
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <Card title="Voter records" hint="Registered-voter health">
          <SegmentedBar segments={health} emptyLabel="No voter records yet." />
        </Card>
        <Card title="Gender" hint="Registered voters">
          <SegmentedBar segments={gender} keepZeros emptyLabel="No voter records yet." />
        </Card>
      </div>
    </main>
  );
}

function KpiCard({ label, value, children }: { label: string; value: number | string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[8.5rem] flex-col rounded-card border border-border bg-surface p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-display text-[1.9rem] font-semibold leading-none text-foreground">{value}</p>
      <div className="mt-auto pt-3">{children}</div>
    </div>
  );
}

function Card({
  title,
  hint,
  className = "",
  children,
}: {
  title: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`rounded-card border border-border bg-surface p-5 ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {hint ? <span className="text-xs text-muted">{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}
