import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient } from "@/lib/supabase/server";
import { requireCaller } from "@/lib/auth/caller";
import { roleLabel } from "@/lib/terms";
import { ACTION_META, ACTION_KEYS } from "@/lib/activity-meta";
import { Pager } from "@/components/admin/pager";
import { PAGE_SIZE, takePage, buildQuery, sanitizeQuery } from "@/lib/admin-list";
import { chipClasses } from "@/components/ui/chip";

export const metadata: Metadata = {
  title: "Activity",
  robots: { index: false, follow: false },
};

type LogRow = {
  id: string;
  created_at: string;
  actor_name: string;
  actor_role: string | null;
  action: string;
  summary: string;
};

// Action labels + tones live in lib/activity-meta (one source of truth shared with
// the emitters). Unknown actions still fall back to the raw key below, so a newly
// added action is never silently invisible.
const TONE_CLASS: Record<string, string> = {
  neutral: "border-border bg-surface-muted text-muted",
  good: "border-success/30 bg-success-soft text-success",
  warn: "border-warning/30 bg-warning-soft text-warning",
  bad: "border-danger/30 bg-danger-soft text-danger",
};

// National and super admins see the whole log; a partner admin sees only their own
// partition. RLS enforces this too (activity_log_select_scoped, CR-0026), so this
// guard is the courtesy, not the control.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const asDate = (v: string | undefined) => (v && DATE_RE.test(v) ? v : undefined);

export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; q?: string; from?: string; to?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const action = sp.action;
  const q = sanitizeQuery(sp.q);
  const from = asDate(sp.from);
  const to = asDate(sp.to);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const supabase = await createClient();
  const { profile: me } = await requireCaller();

  // Who may see the activity page. A partner admin is admitted too: RLS (0046)
  // scopes their reads to their own partition, so they only ever see their rows.
  const canViewLogs =
    me.role === "national_admin" || me.role === "super_admin" || me.role === "partner_admin";

  // The read policy also requires status='active' (CR-0009). A national admin who
  // has not supplied a voter's card is not active, so RLS returns nothing — which
  // would otherwise read as "no activity" instead of "your account isn't active".
  if (canViewLogs && me.status !== "active") {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-6 py-16">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Activity</h1>
        <p className="text-sm text-muted">
          Your account isn&apos;t fully active yet, so this is hidden. Add your voter&apos;s card
          number to unlock it.
        </p>
        <Link href="/app/account" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline lg:min-h-0">
          Go to your account
        </Link>
      </main>
    );
  }

  if (!canViewLogs) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-6 py-16">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Activity</h1>
        <p className="text-sm text-muted">This area is for the National Coordinator or owner.</p>
        <Link href="/app" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline lg:min-h-0">
          Back to your area
        </Link>
      </main>
    );
  }

  // Filters (CR-0030): action type, actor-name search, date range, pagination.
  const offset = (page - 1) * PAGE_SIZE;
  let query = supabase
    .from("activity_log")
    .select("id, created_at, actor_name, actor_role, action, summary")
    .order("created_at", { ascending: false });
  if (action) query = query.eq("action", action);
  if (q) query = query.ilike("actor_name", `%${q}%`);
  if (from) query = query.gte("created_at", from);
  if (to) query = query.lte("created_at", `${to}T23:59:59.999Z`);
  const { data } = await query.range(offset, offset + PAGE_SIZE);
  const { page: rows, hasMore } = takePage((data ?? []) as LogRow[]);

  const anyFilter = Boolean(action || q || from || to);
  const pagerParams = buildQuery({ action, q, from, to });

  const when = (iso: string) =>
    new Date(iso).toLocaleString("en-NG", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  const filters = ACTION_KEYS;

  return (
    <main className="app-fade-in mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">Activity</h1>
      <p className="mt-1 text-sm text-muted">
        What has been happening across the platform. Newest first.
      </p>

      <form method="get" className="mt-6 flex flex-col gap-3">
        {action ? <input type="hidden" name="action" value={action} /> : null}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-0 flex-[2] basis-56 flex-col gap-1.5">
            <span className="text-sm font-semibold text-foreground">Search by person</span>
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Who did it (actor name)"
              aria-label="Search activity by actor name"
              className="min-h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-foreground placeholder:text-muted focus:outline-2 focus:outline-offset-1 focus:outline-ring"
            />
          </label>
          <label className="flex min-w-0 flex-1 basis-36 flex-col gap-1.5">
            <span className="text-sm font-semibold text-foreground">From</span>
            <input type="date" name="from" defaultValue={from ?? ""} className="min-h-11 w-full rounded-sm border border-border bg-surface px-3 text-base text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-ring" />
          </label>
          <label className="flex min-w-0 flex-1 basis-36 flex-col gap-1.5">
            <span className="text-sm font-semibold text-foreground">To</span>
            <input type="date" name="to" defaultValue={to ?? ""} className="min-h-11 w-full rounded-sm border border-border bg-surface px-3 text-base text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-ring" />
          </label>
        </div>
        <div className="flex gap-2">
          <button type="submit" className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover">
            Apply
          </button>
          {anyFilter ? (
            <a href="/app/logs" className="inline-flex min-h-11 items-center justify-center rounded-md border border-ring px-4 text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted">
              Clear
            </a>
          ) : null}
        </div>
      </form>

      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={{ pathname: "/app/logs", query: buildQuery({ q, from, to }) }} className={chipClasses(!action)}>
          All
        </Link>
        {filters.map((key) => (
          <Link
            key={key}
            href={{ pathname: "/app/logs", query: buildQuery({ action: key, q, from, to }) }}
            className={chipClasses(action === key)}
          >
            {ACTION_META[key].label}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            title={anyFilter ? "No activity matches your filters" : "Nothing recorded yet"}
            description={
              anyFilter
                ? "Adjust or clear the search, dates, or type above."
                : "Activity appears here as people use the platform."
            }
          />
        </div>
      ) : (
        <ul className="mt-6 flex flex-col gap-2">
          {rows.map((r) => {
            const meta = ACTION_META[r.action as keyof typeof ACTION_META] ?? {
              label: r.action,
              tone: "neutral" as const,
            };
            return (
              <li
                key={r.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-card border border-border bg-surface p-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{r.summary}</p>
                  <p className="mt-1 text-xs text-muted">
                    {r.actor_name}
                    {r.actor_role ? ` · ${roleLabel(r.actor_role)}` : ""} · {when(r.created_at)}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold ${TONE_CLASS[meta.tone]}`}
                >
                  {meta.label}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {rows.length > 0 ? <Pager basePath="/app/logs" params={pagerParams} page={page} hasMore={hasMore} /> : null}
    </main>
  );
}
