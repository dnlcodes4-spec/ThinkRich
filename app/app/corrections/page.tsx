import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeading, PageMain } from "@/components/app-shell/page";
import { EmptyState } from "@/components/ui/empty-state";
import { ClearFilters, FilterButton, FilterRow, ListFilters } from "@/components/ui/list-filters";
import { ListPager, parseShown } from "@/components/ui/list-pager";
import type { MemberStatus } from "@/components/ui/status-pill";
import { PAGE_SIZE, buildQuery, buildSearchOr, parseCorrectionStatus, sanitizeQuery, takePage } from "@/lib/admin-list";
import { areaPhrase } from "@/lib/area";
import { requireCaller } from "@/lib/auth/caller";
import { getCallerPartner } from "@/lib/auth/partner";
import { shortDate } from "@/lib/dates";
import { counted, number } from "@/lib/home";
import { placeLine } from "@/lib/person-search";
import { canReviewCorrections } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { MEMBER_SEARCH_COLUMNS } from "@/lib/members-filter";
import { fieldLabel, isChangeField } from "../members/change-request-fields";
import { shownName } from "../members/records";
import { Requests, type CorrectionRow } from "./requests";

export const metadata: Metadata = {
  title: "Correction requests",
  robots: { index: false, follow: false },
};

const BASE = "/app/corrections";

// What people have asked to correct, across the caller's area. RLS scopes the
// rows; the filters only narrow them. Applying or declining is for State
// Coordinators and up, checked again by the action and by the database
// (review_change_request, 0062). Lower tiers can look.
export default async function CorrectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string; show?: string }>;
}) {
  const supabase = await createClient();
  const { profile: me } = await requireCaller();
  if (me.role === "member") notFound();

  const sp = await searchParams;
  const q = sanitizeQuery(sp.q);
  const status = parseCorrectionStatus(sp.status);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const shown = parseShown(sp.show);
  const offset = (page - 1) * PAGE_SIZE;
  const searchOr = buildSearchOr(q, MEMBER_SEARCH_COLUMNS);
  const active = (q ? 1 : 0) + (status === "pending" ? 0 : 1);

  // members!inner, so a search on the person filters the requests.
  let list = supabase
    .from("change_requests")
    .select(
      "id, field, new_value, reason, status, created_at, members!inner(id, full_name, membership_number, status, user_id, email, date_of_birth, account_number, account_name, bank_name, wards(name), lgas(name), states(name))",
      { count: "exact" },
    );
  if (searchOr) list = list.or(searchOr, { referencedTable: "members" });
  if (status !== "any") list = list.eq("status", status);

  const [found, waiting, area, partner] = await Promise.all([
    list
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + shown), // one extra row to detect a next page
    supabase.from("change_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    areaPhrase(supabase, me),
    getCallerPartner(),
  ]);
  if (found.error) console.error(`[corrections] list failed: ${found.error.code}`);
  if (waiting.error) console.error(`[corrections] waiting count failed: ${waiting.error.code}`);

  // What is on, in the address's own words.
  const params = buildQuery({ q, status: status === "pending" ? undefined : status });
  const { page: requests, hasMore } = takePage(found.data ?? [], shown);
  // Deciding the last one on a page, or an old link, can leave it empty.
  if (requests.length === 0 && page > 1) {
    const qs = new URLSearchParams(params).toString();
    if (!found.error || found.error.code === "PGRST103") redirect(qs ? `${BASE}?${qs}` : BASE);
  }

  const words = (field: string, value: string | null) =>
    value && field === "date_of_birth" ? shortDate(value) : value;
  const rows: CorrectionRow[] = requests.map((r) => ({
    id: r.id,
    memberId: r.members.id,
    name: shownName(r.members),
    number: r.members.membership_number,
    place: placeLine(r.members.wards?.name, r.members.lgas?.name, r.members.states?.name),
    field: fieldLabel(r.field),
    // Only the detail in question leaves the server, and only while it is undecided.
    now: r.status === "pending" && isChangeField(r.field) ? words(r.field, r.members[r.field]) : undefined,
    want: words(r.field, r.new_value) ?? "",
    reason: r.reason,
    asked: r.created_at,
    status: r.status as MemberStatus,
    canBeTold: !!r.members.user_id,
  }));

  const canReview = canReviewCorrections(me.role);
  const waitingFor = canReview ? null : me.partner_id ? "your Partner Admin" : "a State Coordinator";
  const noun = partner.state === "active" && partner.kind === "community" ? "member" : "voter";
  const total = found.error ? null : (found.count ?? null);
  const where = area ? ` ${area}` : "";
  const sub =
    waiting.error || waiting.count === null
      ? "The number waiting could not be loaded. Reload the page to try again."
      : waiting.count === 0
        ? `Nothing is waiting${where}.`
        : `${number(waiting.count)} waiting for ${waitingFor ?? "you"}${where}.`;

  return (
    <PageMain>
      <ListFilters
        basePath={BASE}
        params={params}
        searchLabel={`${noun === "member" ? "Member" : "Voter"} name or number`}
        selects={[
          {
            name: "status",
            label: "Status",
            any: "Waiting",
            options: [
              { value: "approved", label: "Applied" },
              { value: "rejected", label: "Declined" },
              { value: "any", label: "Any status" },
            ],
          },
        ]}
        toggles={[]}
        active={active}
      >
        <Requests
          // Another page or filter starts from its own first request.
          key={new URLSearchParams({ ...params, page: String(page) }).toString()}
          rows={rows}
          query={buildQuery({
            ...params,
            page: page > 1 ? String(page) : undefined,
            show: shown > PAGE_SIZE ? String(shown) : undefined,
          })}
          noun={noun}
          waitingFor={waitingFor}
          deciders={me.partner_id ? "a State Coordinator or Partner Admin in your organisation" : "a State Coordinator or above"}
          top={
            <>
              <PageHeading title="Correction requests" sub={sub} />
              <FilterRow />
              <div className="flex flex-col lg:hidden">
                <FilterButton showLabel={total === null ? "Show them" : `Show ${counted(total, "request", "requests")}`} />
              </div>
              {rows.length > 0 ? null : found.error ? (
                <p className="border-t border-border-strong py-4 text-base text-muted">
                  The requests could not be loaded. Reload the page to try again.
                </p>
              ) : active ? (
                <EmptyState
                  icon="search"
                  title="No requests match"
                  description="Change the search or the status, or clear them both."
                  action={<ClearFilters />}
                />
              ) : (
                <EmptyState
                  icon="check"
                  title="Nothing is waiting"
                  description={`New requests from ${noun}s${where} will appear here.`}
                />
              )}
            </>
          }
          bottom={
            <ListPager
              basePath={BASE}
              params={params}
              page={page}
              shown={shown}
              rows={rows.length}
              total={total}
              hasMore={hasMore}
            />
          }
        />
      </ListFilters>
    </PageMain>
  );
}
