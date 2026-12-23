import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient } from "@/lib/supabase/server";
import { requireCaller } from "@/lib/auth/caller";
import { DataTable, type Column } from "@/components/ui/data-table";
import { RecordCard } from "@/components/ui/record-card";
import { StatusPill, type MemberStatus } from "@/components/ui/status-pill";
import { MemberLoginCell } from "./member-login-cell";
import { MemberLifecycleCell } from "./member-lifecycle-cell";
import { buttonClasses } from "@/components/ui/button";
import { chipClasses } from "@/components/ui/chip";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";
import { Pager } from "@/components/admin/pager";
import { PAGE_SIZE, takePage, buildQuery, type GeoFilter } from "@/lib/admin-list";
import {
  parseMemberListFilters,
  applyMemberListFilters,
  hasActiveMemberFilters,
} from "@/lib/members-filter";

export const metadata: Metadata = {
  title: "Registered voters",
  robots: { index: false, follow: false },
};

type Row = {
  id: string;
  membership_number: string;
  full_name: string;
  status: MemberStatus;
  created_at: string;
  email: string | null;
  user_id: string | null;
};

// The list is scoped by RLS: a leader sees the members they registered; admins
// see the members within their geography. The filters below only *narrow* within
// that scope; authorization stays in the database (CR-0028).
export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    filter?: string;
    status?: string;
    state?: string;
    lga?: string;
    ward?: string;
    pu?: string;
    page?: string;
  }>;
}) {
  const supabase = await createClient();
  const { profile } = await requireCaller();
  const isLeader = profile.role === "leader";

  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  // The caller's own scope is the ceiling; a filter can never widen it. Levels the
  // caller is locked to are not shown as pickable; below them they may filter.
  const locked: GeoFilter = {
    state_id: profile.state_id ?? undefined,
    lga_id: profile.lga_id ?? undefined,
    ward_id: profile.ward_id ?? undefined,
    polling_unit_id: profile.polling_unit_id ?? undefined,
  };
  const filters = parseMemberListFilters(sp, locked);
  const { q, geo, status, noEmailOnly } = filters;
  // A caller locked all the way to a polling unit (leader, unit coordinator) has
  // nothing geographic left to choose.
  const showGeo = !profile.polling_unit_id;

  const offset = (page - 1) * PAGE_SIZE;
  // The same filters drive the list, the count, and the CSV export (members-filter).
  const { data } = await applyMemberListFilters(
    supabase.from("members").select("id, membership_number, full_name, status, created_at, email, user_id"),
    filters,
  )
    .order("membership_number", { ascending: true })
    .range(offset, offset + PAGE_SIZE); // one extra row to detect a next page
  const { page: rows, hasMore } = takePage((data ?? []) as Row[]);

  // Exact count of the same filtered set, for an honest total in the header.
  const { count: total } = await applyMemberListFilters(
    supabase.from("members").select("id", { count: "exact", head: true }),
    filters,
  );
  const activeCount = rows.filter((r) => r.status === "active").length;
  const anyFilter = hasActiveMemberFilters(filters);

  // Standing count of in-scope members with no email, for the quick-filter toggle.
  const { count: noEmailCount } = await supabase
    .from("members")
    .select("id", { count: "exact", head: true })
    .is("email", null)
    .neq("status", "deleted");

  // Retention dates for frozen members (drives the delete gate on their actions).
  const frozenIds = rows.filter((r) => r.status === "frozen").map((r) => r.id);
  const retentionByMember = new Map<string, string>();
  if (frozenIds.length) {
    const { data: reqs } = await supabase
      .from("opt_out_requests")
      .select("member_id, retention_until")
      .eq("status", "frozen")
      .in("member_id", frozenIds);
    for (const req of reqs ?? []) retentionByMember.set(req.member_id, req.retention_until);
  }

  const registered = (r: Row) =>
    new Date(r.created_at).toLocaleDateString("en-NG", { year: "numeric", month: "short", day: "numeric" });

  const columns: Column<Row>[] = [
    {
      key: "name",
      header: "Voter",
      render: (r) => (
        <Link href={`/app/members/${r.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
          {r.full_name}
        </Link>
      ),
    },
    { key: "number", header: "Number", className: "font-mono", render: (r) => r.membership_number },
    { key: "registered", header: "Registered", render: (r) => registered(r) },
    { key: "status", header: "Status", render: (r) => <StatusPill status={r.status} /> },
    {
      key: "login",
      header: "Login",
      render: (r) => <MemberLoginCell id={r.id} hasLogin={!!r.user_id} hasEmail={!!r.email} />,
    },
  ];

  if (rows.some((r) => r.status === "frozen")) {
    columns.push({
      key: "actions",
      header: "Actions",
      render: (r) => (
        <MemberLifecycleCell id={r.id} status={r.status} retentionUntil={retentionByMember.get(r.id) ?? null} />
      ),
    });
  }

  // Params to preserve across the pager links and the export (same filters).
  const pagerParams = buildQuery({
    q,
    status,
    filter: noEmailOnly ? "no-email" : undefined,
    state: geo.state_id,
    lga: geo.lga_id,
    ward: geo.ward_id,
    pu: geo.polling_unit_id,
  });
  const exportQs = new URLSearchParams(pagerParams).toString();
  const exportHref = exportQs ? `/app/members/export?${exportQs}` : "/app/members/export";

  const summary = isLeader && !anyFilter
    ? `${activeCount} of 10 active${(total ?? 0) > activeCount ? ` · ${(total ?? 0) - activeCount} paused` : ""}.`
    : `${total ?? 0} ${total === 1 ? "voter" : "voters"}${anyFilter ? " match your filters" : " in your scope"}.`;

  return (
    <main className="app-fade-in mx-auto w-full max-w-4xl flex-1 px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">
            {isLeader ? "Your voters" : "Registered voters"}
          </h1>
          <p className="mt-1 text-sm text-muted">{summary}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(total ?? 0) > 0 ? (
            <a href={exportHref} className={buttonClasses({ variant: "secondary" })}>
              Export CSV
            </a>
          ) : null}
          {isLeader ? (
            <Link href="/app/register" className={buttonClasses()}>
              Register a voter
            </Link>
          ) : null}
        </div>
      </div>

      <AdminFilterBar
        basePath="/app/members"
        current={{ q, status, ...geo }}
        locked={locked}
        searchPlaceholder="Name or membership number"
        showGeo={showGeo}
        statusOptions={[
          { value: "active", label: "Active" },
          { value: "frozen", label: "Paused" },
          { value: "deleted", label: "Removed" },
        ]}
        hasActiveFilters={anyFilter}
      />

      {noEmailOnly || (noEmailCount ?? 0) > 0 ? (
        <div className="mt-3">
          <Link
            href={noEmailOnly ? { pathname: "/app/members", query: buildQuery({ q }) } : { pathname: "/app/members", query: { filter: "no-email" } }}
            aria-current={noEmailOnly ? "true" : undefined}
            className={chipClasses(noEmailOnly)}
          >
            {noEmailOnly ? "Showing voters with no email" : "Filter: no email on file"}
            {!noEmailOnly && noEmailCount ? (
              <span className="rounded-full bg-surface-muted px-1.5 text-muted">{noEmailCount}</span>
            ) : null}
          </Link>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <div className="mt-10">
          {anyFilter ? (
            <EmptyState
              title="No voters match your filters"
              description="Adjust or clear the search, area, or status above."
            />
          ) : isLeader ? (
            <EmptyState
              title="No voters yet"
              description="Register your first voter and they will appear here."
              action={
                <Link href="/app/register" className={buttonClasses()}>
                  Register your first voter
                </Link>
              }
            />
          ) : (
            <EmptyState
              title="No voters yet"
              description="Voters appear here once leaders in your scope register them."
            />
          )}
        </div>
      ) : (
        <>
          <DataTable
            className="mt-8 hidden lg:block"
            columns={columns}
            rows={rows}
            getRowKey={(r) => r.id}
            caption="Registered voters in your scope"
          />
          <ul className="mt-8 flex flex-col gap-3 lg:hidden">
            {rows.map((r) => (
              <li key={r.id}>
                <RecordCard
                  name={r.full_name}
                  identifier={r.membership_number}
                  facts={`Registered ${registered(r)}`}
                  status={r.status}
                  actions={
                    <>
                      <Link href={`/app/members/${r.id}`} className={buttonClasses({ size: "sm" })}>
                        Details
                      </Link>
                      {r.status === "frozen" ? (
                        <MemberLifecycleCell
                          id={r.id}
                          status={r.status}
                          retentionUntil={retentionByMember.get(r.id) ?? null}
                        />
                      ) : (
                        <MemberLoginCell id={r.id} hasLogin={!!r.user_id} hasEmail={!!r.email} />
                      )}
                    </>
                  }
                />
              </li>
            ))}
          </ul>
          <Pager basePath="/app/members" params={pagerParams} page={page} hasMore={hasMore} />
        </>
      )}
    </main>
  );
}
