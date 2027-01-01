import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { geoOptions } from "@/components/admin/geo-options";
import { PageHeading, PageMain } from "@/components/app-shell/page";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ClearFilters, FilterButton, FilterRow, ListFilters, type FilterSelect } from "@/components/ui/list-filters";
import { ListPager, parseShown } from "@/components/ui/list-pager";
import type { MemberStatus } from "@/components/ui/status-pill";
import { PAGE_SIZE, buildQuery, takePage, type GeoFilter } from "@/lib/admin-list";
import { requireCaller, type CallerProfile } from "@/lib/auth/caller";
import { getCallerPartner } from "@/lib/auth/partner";
import { counted } from "@/lib/home";
import {
  activeMemberFilters,
  applyMemberListFilters,
  parseMemberListFilters,
  rosterLine,
  type MemberListSearchParams,
} from "@/lib/members-filter";
import { placeLine } from "@/lib/person-search";
import { createClient } from "@/lib/supabase/server";
import { BulkRoster } from "./bulk-roster";
import { deleteGates, shownName } from "./records";

export const metadata: Metadata = {
  title: "Registered voters",
  robots: { index: false, follow: false },
};

type Supabase = Awaited<ReturnType<typeof createClient>>;
const BASE = "/app/members";

// The list is scoped by RLS: a leader sees the members they registered; admins
// see the members within their geography. The filters below only *narrow* within
// that scope; authorization stays in the database (CR-0028).
export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<MemberListSearchParams & { page?: string; show?: string }>;
}) {
  const supabase = await createClient();
  const { profile } = await requireCaller();
  const isLeader = profile.role === "leader";
  const partner = await getCallerPartner();
  const community = partner.state === "active" && partner.kind === "community";
  const noun = community ? "member" : "voter";

  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const shown = parseShown(sp.show);

  // The caller's own scope is the ceiling; a filter can never widen it. Levels the
  // caller is locked to are not shown as pickable; below them they may filter.
  const locked: GeoFilter = {
    state_id: profile.state_id ?? undefined,
    lga_id: profile.lga_id ?? undefined,
    ward_id: profile.ward_id ?? undefined,
    polling_unit_id: profile.polling_unit_id ?? undefined,
  };
  const filters = parseMemberListFilters(sp, locked);
  const { q, geo, status, noEmailOnly, noLoginOnly } = filters;
  const active = activeMemberFilters(filters, locked);

  const offset = (page - 1) * PAGE_SIZE;
  const head = () => supabase.from("members").select("id", { count: "exact", head: true });
  // The same area the list is held to, so the heading and the list agree.
  const mine = () => applyMemberListFilters(head(), parseMemberListFilters({}, locked));
  // The list, the counts and the CSV export share one set of filters, so they
  // cannot disagree. With no filter on, the heading's counts are the total.
  const [list, matching, activeN, pausedN, removedN, noEmail, places, home] = await Promise.all([
    applyMemberListFilters(
      supabase
        .from("members")
        .select(
          "id, membership_number, full_name, status, created_at, email, user_id, wards(name), lgas(name), states(name)",
        ),
      filters,
    )
      .order("membership_number", { ascending: true })
      .range(offset, offset + shown), // one extra row to detect a next page
    active ? count("matching", applyMemberListFilters(head(), filters)) : null,
    count("active", mine().eq("status", "active")),
    count("paused", mine().eq("status", "frozen")),
    count("removed", mine().eq("status", "deleted")),
    count("no email", mine().is("email", null).is("user_id", null).neq("status", "deleted")),
    geoOptions(locked, geo),
    isLeader ? leaderPlace(supabase, profile) : undefined,
  ]);
  if (list.error) console.error(`[members] list failed: ${list.error.code}`);

  // What is on, in the address's own words. Kept by the page links and the export.
  const params = buildQuery({
    q,
    status,
    filter: noEmailOnly ? "no-email" : noLoginOnly ? "no-login" : undefined,
    state: locked.state_id ? undefined : geo.state_id,
    lga: locked.lga_id ? undefined : geo.lga_id,
    ward: locked.ward_id ? undefined : geo.ward_id,
    pu: locked.polling_unit_id ? undefined : geo.polling_unit_id,
  });

  const { page: found, hasMore } = takePage(list.data ?? [], shown);
  // An old link to a page that no longer exists.
  if (!list.error && found.length === 0 && page > 1) redirect(`${BASE}?${new URLSearchParams(params)}`);

  const gates = await deleteGates(
    supabase,
    found.filter((m) => m.status === "frozen").map((m) => m.id),
  );
  const rows = found.map((m) => ({
    id: m.id,
    membership_number: m.membership_number,
    full_name: shownName(m),
    status: m.status as MemberStatus,
    created_at: m.created_at,
    email: m.email,
    user_id: m.user_id,
    place: isLeader
      ? undefined
      : placeLine(m.wards?.name, m.lgas?.name, locked.state_id ? null : m.states?.name),
    gate: gates.get(m.id) ?? null,
  }));

  const counts =
    activeN === null || pausedN === null || removedN === null
      ? null
      : { active: activeN, paused: pausedN, removed: removedN };
  const everyone = counts ? counts.active + counts.paused + counts.removed : null;
  const total = active ? matching : everyone;

  const exportQs = new URLSearchParams(params).toString();
  const exportButton =
    rows.length > 0 ? (
      <a href={`${BASE}/export${exportQs ? `?${exportQs}` : ""}`} className={buttonClasses({ variant: "secondary" })}>
        Export CSV
      </a>
    ) : null;

  const place = (name: string, label: string, any: string, options: { id: string; name: string }[] | null, resets: string[]) =>
    options ? [{ name, label, any, resets, options: options.map((o) => ({ value: o.id, label: o.name })) }] : [];
  const selects: FilterSelect[] = [
    ...place("state", "State", "All states", places.state, ["lga", "ward", "pu"]),
    ...place("lga", "LGA", "All LGAs", places.lga, ["ward", "pu"]),
    ...place("ward", "Ward", "All wards", places.ward, ["pu"]),
    ...place("pu", "Polling unit", "All polling units", places.polling_unit, []),
    {
      name: "status",
      label: "Status",
      any: "Any status",
      options: [
        { value: "active", label: "Active" },
        { value: "frozen", label: "Paused" },
        { value: "deleted", label: "Removed" },
      ],
    },
  ];
  // The count is for the whole area, so it goes once another filter narrows that.
  const toggles = [
    ...(noEmail || noEmailOnly
      ? [{ name: "filter", value: "no-email", label: "No email on file", count: active ? null : noEmail }]
      : []),
    // Reached from a leader's home page.
    ...(noLoginOnly ? [{ name: "filter", value: "no-login", label: "Cannot sign in", count: null }] : []),
  ];

  // Nobody at all yet: nothing to search or filter.
  const bare = !active && !list.error && rows.length === 0;

  return (
    <PageMain>
      <PageHeading
        title={isLeader ? "My voters" : community ? "Members" : "Registered voters"}
        sub={
          counts ? rosterLine(counts, noun, home ?? undefined) : "The totals could not be loaded. Reload the page to try again."
        }
        action={exportButton}
      />
      {bare ? (
        <EmptyState
          icon="members"
          title={`No ${noun}s yet`}
          description={
            isLeader
              ? "Register your first voter and they will appear here."
              : "People appear here as soon as they are registered."
          }
          action={
            <Link href="/app/register" className={buttonClasses({ variant: "secondary" })}>
              Register a {noun}
            </Link>
          }
        />
      ) : (
        <ListFilters
          basePath={BASE}
          params={params}
          searchLabel="Name or membership number"
          selects={selects}
          toggles={toggles}
          active={active}
        >
          <FilterRow />
          <BulkRoster
            rows={rows}
            noun={noun}
            filterButton={
              <FilterButton key="filter" showLabel={total === null ? "Show them" : `Show ${counted(total, noun, `${noun}s`)}`} />
            }
            empty={
              list.error ? (
                <p className="border-t border-border-strong py-4 text-base text-muted">
                  This list could not be loaded. Reload the page to try again.
                </p>
              ) : (
                <EmptyState
                  icon="search"
                  title={`No ${noun}s match`}
                  description="Change the search or the filters, or clear them all."
                  action={<ClearFilters />}
                />
              )
            }
          />
          <ListPager
            basePath={BASE}
            params={params}
            page={page}
            shown={shown}
            rows={rows.length}
            total={total}
            hasMore={hasMore}
          />
          {exportButton ? <div className="flex flex-col lg:hidden">{exportButton}</div> : null}
        </ListFilters>
      )}
    </PageMain>
  );
}

/** A count, or null when it could not be read: never shown as 0. */
async function count(
  what: string,
  query: PromiseLike<{ count: number | null; error: { code: string } | null }>,
): Promise<number | null> {
  const { count: n, error } = await query;
  if (error) console.error(`[members] ${what} count failed: ${error.code}`);
  return error ? null : (n ?? 0);
}

/** "Oregun, Ikeja, Lagos": where all of a leader's voters live. */
async function leaderPlace(supabase: Supabase, profile: CallerProfile): Promise<string | null> {
  if (!profile.ward_id) return null;
  const { data, error } = await supabase
    .from("wards")
    .select("name, lgas(name, states(name))")
    .eq("id", profile.ward_id)
    .maybeSingle();
  if (error) console.error(`[members] leader's ward failed: ${error.code}`);
  return data ? placeLine(data.name, data.lgas?.name, data.lgas?.states?.name) : null;
}
