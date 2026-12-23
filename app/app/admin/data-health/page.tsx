import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireCaller } from "@/lib/auth/caller";
import { isNationalTier } from "@/lib/terms";
import { roleLabel } from "@/lib/terms";

export const metadata: Metadata = {
  title: "Data health",
  robots: { index: false, follow: false },
};

// A small set of data-quality checks for the top tier (CR-0033): surface records
// that are inconsistent or incomplete so an admin can fix them, instead of the
// problems accumulating silently and corrupting counts. Read-only; everything runs
// under the caller's RLS, and the top tier is unscoped so it sees the whole set.
const STAFF_NOT_MEMBER = "member"; // the base voter role; everything else is staff

export default async function DataHealthPage() {
  const supabase = await createClient();
  const { profile: me } = await requireCaller();

  if (!isNationalTier(me.role)) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-6 py-16">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Data health</h1>
        <p className="text-sm text-muted">This area is for the National Coordinator or owner.</p>
        <Link href="/app" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
          Back to your area
        </Link>
      </main>
    );
  }

  const [{ count: noPhone }, { count: noEmail }, { data: staffNoVin }, { data: staff }] = await Promise.all([
    supabase.from("members").select("id", { count: "exact", head: true }).is("phone", null).neq("status", "deleted"),
    supabase.from("members").select("id", { count: "exact", head: true }).is("email", null).neq("status", "deleted"),
    supabase
      .from("profiles")
      .select("id, full_name, role")
      .neq("role", STAFF_NOT_MEMBER)
      .is("vin_id", null)
      .eq("status", "active")
      .order("full_name")
      .limit(100),
    supabase
      .from("profiles")
      .select("id, full_name, role, state_id")
      .neq("role", STAFF_NOT_MEMBER)
      .not("state_id", "is", null)
      .limit(5000),
  ]);

  // Staff who are also voters, whose profile state differs from their own voter
  // record's state (the Oyo/Ekiti inconsistency found during review).
  const staffIds = (staff ?? []).map((s) => s.id);
  const memberByUser = new Map<string, { state_id: string | null; membership_number: string }>();
  if (staffIds.length) {
    const { data: mem } = await supabase
      .from("members")
      .select("user_id, state_id, membership_number")
      .in("user_id", staffIds);
    for (const m of mem ?? []) if (m.user_id) memberByUser.set(m.user_id, m);
  }
  const mismatches = (staff ?? [])
    .map((s) => ({ ...s, member: memberByUser.get(s.id) }))
    .filter((s) => s.member && s.member.state_id && s.state_id && s.member.state_id !== s.state_id);

  const checks = [
    {
      key: "no-phone",
      title: "Voters without a phone number",
      count: noPhone ?? 0,
      ok: "Every voter has a phone number.",
      detail: "Phone is required for new registrations (CR-0017); these predate that.",
      href: null as string | null,
    },
    {
      key: "no-email",
      title: "Voters without an email",
      count: noEmail ?? 0,
      ok: "Every voter has an email on file.",
      detail: "Email is required (CR-0025); fill the gap from the roster.",
      href: "/app/members?filter=no-email",
    },
  ];

  return (
    <main className="app-fade-in mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">Data health</h1>
      <p className="mt-1 text-sm text-muted">
        Inconsistent or incomplete records to review. Nothing here changes data; it only points at what to fix.
      </p>

      <div className="mt-8 flex flex-col gap-4">
        {checks.map((c) => (
          <section key={c.key} className="rounded-card border border-border bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-foreground">{c.title}</h2>
              <span
                className={`rounded-full border px-2.5 py-1 text-xs font-bold ${
                  c.count > 0
                    ? "border-warning/30 bg-warning-soft text-warning"
                    : "border-success/30 bg-success-soft text-success"
                }`}
              >
                {c.count > 0 ? c.count : "All good"}
              </span>
            </div>
            <p className="mt-2 text-sm text-muted">{c.count > 0 ? c.detail : c.ok}</p>
            {c.count > 0 && c.href ? (
              <Link href={c.href} className="mt-3 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline">
                View and fix →
              </Link>
            ) : null}
          </section>
        ))}

        {/* Active staff missing a voter's card (CR-0009 requires one to be active). */}
        <section className="rounded-card border border-border bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-foreground">Active staff without a voter&apos;s card (VIN)</h2>
            <span
              className={`rounded-full border px-2.5 py-1 text-xs font-bold ${
                (staffNoVin?.length ?? 0) > 0
                  ? "border-warning/30 bg-warning-soft text-warning"
                  : "border-success/30 bg-success-soft text-success"
              }`}
            >
              {staffNoVin?.length ? staffNoVin.length : "All good"}
            </span>
          </div>
          {staffNoVin && staffNoVin.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {staffNoVin.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3">
                  <span className="font-medium text-foreground">{s.full_name}</span>
                  <span className="text-xs capitalize text-muted">{roleLabel(s.role)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">Every active staff account carries a voter&apos;s card.</p>
          )}
        </section>

        {/* Staff whose profile area disagrees with their own voter record. */}
        <section className="rounded-card border border-border bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-foreground">Profile area differs from voter record</h2>
            <span
              className={`rounded-full border px-2.5 py-1 text-xs font-bold ${
                mismatches.length > 0
                  ? "border-warning/30 bg-warning-soft text-warning"
                  : "border-success/30 bg-success-soft text-success"
              }`}
            >
              {mismatches.length > 0 ? mismatches.length : "All good"}
            </span>
          </div>
          {mismatches.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {mismatches.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-medium text-foreground">
                    {s.full_name} <span className="text-xs capitalize text-muted">({roleLabel(s.role)})</span>
                  </span>
                  <span className="font-mono text-xs text-muted">{s.member?.membership_number}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">No staff account&apos;s area disagrees with its voter record.</p>
          )}
        </section>
      </div>
    </main>
  );
}
