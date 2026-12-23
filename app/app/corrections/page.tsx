import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient } from "@/lib/supabase/server";
import { requireCaller } from "@/lib/auth/caller";
import { fieldLabel } from "@/app/app/members/change-request-fields";
import { reviewChangeRequest } from "@/app/app/members/detail-actions";
import { isNationalTier, isPartnerScoped } from "@/lib/terms";
import { Button } from "@/components/ui/button";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";
import { Pager } from "@/components/admin/pager";
import {
  PAGE_SIZE,
  sanitizeQuery,
  buildSearchOr,
  takePage,
  parseCorrectionStatus,
  buildQuery,
} from "@/lib/admin-list";

export const metadata: Metadata = {
  title: "Correction requests",
  robots: { index: false, follow: false },
};

// The review queue: corrections members have asked for, across the caller's scope.
// RLS scopes the rows (a coordinator sees only their own area). Acting on a request
// is restricted to state-level admins, exactly as on member detail and in
// reviewChangeRequest itself, which re-checks the role server-side. Lower tiers
// still see the queue read-only. CR-0028 adds search (member name/number), a status
// filter, and pagination; it only narrows within the RLS-scoped rows.
type Row = {
  id: string;
  field: string;
  new_value: string;
  reason: string | null;
  status: string;
  created_at: string;
  members: { id: string; full_name: string; membership_number: string } | null;
};

export default async function CorrectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const supabase = await createClient();
  const { profile: me } = await requireCaller();

  if (me.role === "member") {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-6 py-16">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
          Correction requests
        </h1>
        <p className="text-sm text-muted">This area is for leaders and coordinators.</p>
        <Link href="/app" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline lg:min-h-0">
          Back to your area
        </Link>
      </main>
    );
  }

  const canReview = isNationalTier(me.role) || isPartnerScoped(me.role) || me.role === "state_admin";

  const sp = await searchParams;
  const q = sanitizeQuery(sp.q);
  const status = parseCorrectionStatus(sp.status);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  // members!inner so a search on the member's name/number filters the requests.
  let query = supabase
    .from("change_requests")
    .select("id, field, new_value, reason, status, created_at, members!inner(id, full_name, membership_number)");
  const searchOr = buildSearchOr(q, ["full_name", "membership_number"]);
  if (searchOr) query = query.or(searchOr, { referencedTable: "members" });
  if (status) query = query.eq("status", status);
  const { data } = await query.order("created_at", { ascending: false }).range(offset, offset + PAGE_SIZE);
  const { page: rows, hasMore } = takePage((data ?? []) as unknown as Row[]);

  const pendingCount = rows.filter((r) => r.status === "pending").length;
  const anyFilter = Boolean(q || status);
  const pagerParams = buildQuery({ q, status, page: undefined });

  const when = (iso: string) =>
    new Date(iso).toLocaleDateString("en-NG", { year: "numeric", month: "short", day: "numeric" });

  const statusPill = (s: string) =>
    s === "pending" ? (
      <span className="shrink-0 rounded-full border border-warning/30 bg-warning-soft px-2.5 py-1 text-xs font-bold text-warning">
        Waiting for review
      </span>
    ) : s === "approved" ? (
      <span className="shrink-0 rounded-full border border-success/30 bg-success-soft px-2.5 py-1 text-xs font-bold text-success">
        Applied
      </span>
    ) : (
      <span className="shrink-0 rounded-full border border-danger/30 bg-danger-soft px-2.5 py-1 text-xs font-bold text-danger">
        Declined
      </span>
    );

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">
        Correction requests
      </h1>
      <p className="mt-1 text-sm text-muted">
        {status
          ? `Showing ${status} requests.`
          : pendingCount > 0
            ? `${pendingCount} on this page waiting for review${canReview ? "." : ", handled by a State or National Coordinator."}`
            : "What voters have asked to correct about their details."}
      </p>

      <AdminFilterBar
        basePath="/app/corrections"
        current={{ q, status }}
        locked={{}}
        searchPlaceholder="Search by voter name or number"
        statusOptions={[
          { value: "pending", label: "Waiting" },
          { value: "approved", label: "Applied" },
          { value: "rejected", label: "Declined" },
        ]}
        hasActiveFilters={anyFilter}
      />

      {rows.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            title={anyFilter ? "No correction requests match your filters" : "No correction requests"}
            description={
              anyFilter
                ? "Adjust or clear the search or status above."
                : "When a voter asks to correct their details, the request appears here."
            }
          />
        </div>
      ) : (
        <ul className="mt-8 flex flex-col gap-3">
          {rows.map((r) => {
            const pending = r.status === "pending";
            return (
              <li key={r.id} className="rounded-card border border-border bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    {r.members ? (
                      <Link
                        href={`/app/members/${r.members.id}`}
                        className="font-semibold text-foreground underline-offset-4 hover:underline"
                      >
                        {r.members.full_name}
                      </Link>
                    ) : (
                      <span className="font-semibold text-foreground">Voter</span>
                    )}
                    {r.members ? (
                      <p className="font-mono text-xs text-muted">{r.members.membership_number}</p>
                    ) : null}
                  </div>
                  {statusPill(r.status)}
                </div>

                <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[8rem_1fr]">
                  <dt className="text-muted">Change</dt>
                  <dd className="font-medium text-foreground">{fieldLabel(r.field)}</dd>
                  <dt className="text-muted">New value</dt>
                  <dd className="font-medium break-all text-foreground">{r.new_value}</dd>
                  {r.reason ? (
                    <>
                      <dt className="text-muted">Reason</dt>
                      <dd className="text-foreground">{r.reason}</dd>
                    </>
                  ) : null}
                  <dt className="text-muted">Asked</dt>
                  <dd className="text-muted">{when(r.created_at)}</dd>
                </dl>

                {pending && canReview ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <form action={reviewChangeRequest}>
                      <input type="hidden" name="request_id" value={r.id} />
                      <input type="hidden" name="decision" value="approve" />
                      <Button type="submit" size="sm">
                        Approve &amp; apply
                      </Button>
                    </form>
                    <form action={reviewChangeRequest}>
                      <input type="hidden" name="request_id" value={r.id} />
                      <input type="hidden" name="decision" value="reject" />
                      <Button type="submit" variant="destructive" size="sm">
                        Decline
                      </Button>
                    </form>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {rows.length > 0 ? (
        <Pager basePath="/app/corrections" params={pagerParams} page={page} hasMore={hasMore} />
      ) : null}
    </main>
  );
}
