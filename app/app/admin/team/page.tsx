import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  isChangeableRole,
  leavingNote,
  manageableRoles,
  PLACE,
  ROLE_LEVEL,
  type PlaceLevel,
  type Role,
} from "@/app/app/admin/new-account/tiers";
import { geoOptions } from "@/components/admin/geo-options";
import { Icon } from "@/components/app-shell/icons";
import { PageHeading, PageMain } from "@/components/app-shell/page";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ClearFilters, FilterButton, FilterRow, ListFilters, type FilterSelect } from "@/components/ui/list-filters";
import { ListPager, parseShown } from "@/components/ui/list-pager";
import { PAGE_SIZE, buildQuery, buildSearchOr, resolveGeoFilter, sanitizeQuery, takePage, type GeoFilter } from "@/lib/admin-list";
import { areaPhrase } from "@/lib/area";
import { requireCaller } from "@/lib/auth/caller";
import { getCallerPartner } from "@/lib/auth/partner";
import { counted, number } from "@/lib/home";
import { placeLine } from "@/lib/person-search";
import { createClient } from "@/lib/supabase/server";
import { roleLabel } from "@/lib/terms";
import { LevelSelect } from "./level-select";
import { TeamList, type TeamRow } from "./team-list";

export const metadata: Metadata = {
  title: "Team",
  robots: { index: false, follow: false },
};

const BASE = "/app/admin/team";
const LEVELS = Object.keys(PLACE) as PlaceLevel[];
const AREA_HEAD: Partial<Record<Role, string>> = {
  partner_admin: "Partner",
  state_admin: "State",
  lg_admin: "LGA",
  ward_admin: "Ward",
  unit_coordinator: "Polling unit",
  leader: "Polling unit",
};

type Search = { level?: string; q?: string; state?: string; lga?: string; ward?: string; pu?: string; page?: string; show?: string };

// Everyone who ranks below the caller, one role at a time. RLS holds the list to
// the caller's own area; the filters only narrow it (CR-0028).
export default async function TeamPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { profile: me } = await requireCaller();
  const roles = manageableRoles(me.role as Role);

  // A community partner has one admin and a member list, with no accounts below
  // them. Political partners keep the full team view.
  const partner = await getCallerPartner();
  const community = partner.state === "active" && partner.kind === "community";
  if (roles.length === 0 || community) {
    return (
      <PageMain>
        <PageHeading title="Team" />
        <EmptyState
          icon="team"
          title={community ? "There is no team to manage" : "Your role does not manage a team"}
          description={community ? "A community partner has one admin and a list of members." : undefined}
          action={
            <Link href="/app" className={buttonClasses({ variant: "secondary" })}>
              Back to home
            </Link>
          }
        />
      </PageMain>
    );
  }

  const supabase = await createClient();
  const role = roles.find((r) => r === sp.level) ?? roles[0];
  const label = roleLabel(role);
  // The national roles have no area, so nothing to filter by and no column.
  const depth = ROLE_LEVEL[role];
  const q = sanitizeQuery(sp.q);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const shown = parseShown(sp.show);

  const locked: GeoFilter = {
    state_id: me.state_id ?? undefined,
    lga_id: me.lga_id ?? undefined,
    ward_id: me.ward_id ?? undefined,
    polling_unit_id: me.polling_unit_id ?? undefined,
  };
  const geo = resolveGeoFilter(locked, { state_id: sp.state, lga_id: sp.lga, ward_id: sp.ward, polling_unit_id: sp.pu });
  // Only as deep as this role goes, and only what the caller chose themselves.
  const picked = (depth ? LEVELS.slice(0, LEVELS.indexOf(depth) + 1) : [])
    .map((l) => PLACE[l].column)
    .filter((column) => !locked[column] && geo[column]);
  const active = picked.length + (q ? 1 : 0);

  const searchOr = buildSearchOr(q, ["full_name"]);
  const head = (r: Role) => supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", r);
  const narrowed = () => {
    let query = head(role);
    if (searchOr) query = query.or(searchOr);
    for (const column of picked) query = query.eq(column, geo[column]!);
    return query;
  };
  let listQuery = supabase
    .from("profiles")
    .select(
      "id, full_name, status, state_id, lga_id, ward_id, polling_unit_id, states(name), lgas(name), wards(name), polling_units(name), partners(name)",
    )
    .eq("role", role);
  if (searchOr) listQuery = listQuery.or(searchOr);
  for (const column of picked) listQuery = listQuery.eq(column, geo[column]!);

  const offset = (page - 1) * PAGE_SIZE;
  const [list, matching, places, home, ...counts] = await Promise.all([
    listQuery
      .order("full_name")
      .order("id")
      .range(offset, offset + shown), // one extra row to detect a next page
    active ? count("matching", narrowed()) : null,
    depth ? geoOptions(locked, geo, depth) : null,
    areaPhrase(supabase, me),
    ...roles.map((r) => count(r, head(r))),
  ]);
  if (list.error) console.error(`[team] list failed: ${list.error.code}`);
  const countOf = (r: Role) => counts[roles.indexOf(r)];
  const total = active ? matching : countOf(role);

  const params = buildQuery({
    level: role,
    q,
    state: locked.state_id ? undefined : geo.state_id,
    lga: locked.lga_id ? undefined : geo.lga_id,
    ward: locked.ward_id ? undefined : geo.ward_id,
    pu: locked.polling_unit_id ? undefined : geo.polling_unit_id,
  });

  const { page: found, hasMore } = takePage(list.data ?? [], shown);
  // An old link to a page that no longer exists.
  if (!list.error && found.length === 0 && page > 1) redirect(`${BASE}?${new URLSearchParams(params)}`);

  // Only someone another person registered can go back to being a member. Whoever
  // filled in their own membership is its registrar, and that holds them in place.
  const changeable = isChangeableRole(role) || role === "national_admin";
  const own =
    changeable && found.length
      ? await supabase.from("members").select("user_id, registered_by").in("user_id", found.map((r) => r.id))
      : null;
  if (own?.error) console.error(`[team] memberships failed: ${own.error.code}`);
  const wasMember = new Set((own?.data ?? []).filter((m) => m.registered_by !== m.user_id).map((m) => m.user_id));
  const others = changeable ? roles.filter((r) => isChangeableRole(r) && r !== role) : [];

  const rows: TeamRow[] = found.map((r) => {
    const state = locked.state_id ? null : r.states?.name;
    const area = {
      partner_admin: r.partners?.name,
      state_admin: r.states?.name,
      lg_admin: placeLine(r.lgas?.name, state),
      ward_admin: placeLine(r.wards?.name, r.lgas?.name, state),
      unit_coordinator: placeLine(r.polling_units?.name, r.lgas?.name, state),
      leader: placeLine(r.polling_units?.name, r.lgas?.name, state),
    }[role as string];
    return {
      id: r.id,
      name: r.full_name ?? "No name",
      area: area || null,
      active: r.status === "active",
      self: r.id === me.id,
      scope: { state_id: r.state_id, lga_id: r.lga_id, ward_id: r.ward_id, polling_unit_id: r.polling_unit_id },
      // A paused person leaves this list as a member, and nobody could unpause them.
      options: r.status === "active" && wasMember.has(r.id) ? [...others, "member"] : others,
      leaving: r.status === "active" ? leavingNote(role, r.states?.name) : undefined,
    };
  });

  const select = (name: string, text: string, any: string, options: { id: string; name: string }[] | null | undefined, resets: string[]) =>
    options ? [{ name, label: text, any, resets, options: options.map((o) => ({ value: o.id, label: o.name })) }] : [];
  const selects: FilterSelect[] = [
    ...select("state", "State", "All states", places?.state, ["lga", "ward", "pu"]),
    ...select("lga", "LGA", "All LGAs", places?.lga, ["ward", "pu"]),
    ...select("ward", "Ward", "All wards", places?.ward, ["pu"]),
    ...select("pu", "Polling unit", "All polling units", places?.polling_unit, []),
  ];

  const give = (text: string, className?: string) => (
    <Link href="/app/admin/new-account" className={buttonClasses({ variant: "secondary", className })}>
      <Icon name="plus" className="size-4.5" />
      {text}
    </Link>
  );
  const who = roles.length === 1 ? `The ${label}s you look after` : "Everyone you look after";
  const bare = !active && !list.error && rows.length === 0;

  return (
    <PageMain>
      <PageHeading title="Team" sub={`${who}${home ? ` ${home}` : ""}.`} action={give("Give app access")} />

      {roles.length > 1 ? (
        <div className="lg:hidden">
          <LevelSelect
            current={role}
            levels={roles.map((r) => {
              const n = countOf(r);
              return { value: r, label: `${roleLabel(r)}s${n === null ? "" : ` (${number(n)})`}` };
            })}
          />
        </div>
      ) : null}
      {roles.length > 1 ? (
        <nav aria-label="Role" className="flex flex-wrap gap-2 max-lg:hidden">
          {roles.map((r) => {
            const on = r === role;
            const n = countOf(r);
            return (
              <Link
                key={r}
                href={`${BASE}?level=${r}`}
                aria-current={on ? "page" : undefined}
                className={buttonClasses({
                  variant: "secondary",
                  className: on ? "border-primary! bg-nav-active! text-primary!" : undefined,
                })}
              >
                {roleLabel(r)}s
                {n === null ? null : <span className={on ? "font-normal" : "font-normal text-muted"}>{number(n)}</span>}
              </Link>
            );
          })}
        </nav>
      ) : null}

      {bare ? (
        <EmptyState
          icon="team"
          title={`No ${label}s yet`}
          description="People appear here as soon as they are given app access."
          action={give("Give app access")}
        />
      ) : (
        <ListFilters
          // A new role starts with nothing typed.
          key={role}
          basePath={BASE}
          params={params}
          keep={{ level: role }}
          searchLabel="Search by name"
          selects={selects}
          toggles={[]}
          active={active}
        >
          <FilterRow />
          <div className="flex gap-3 *:flex-1 lg:hidden">
            <FilterButton showLabel={total === null ? "Show them" : `Show ${counted(total, label, `${label}s`)}`} />
            {give("Give access")}
          </div>
          {list.error ? (
            <p className="border-t border-border-strong py-4 text-base text-muted">
              This list could not be loaded. Reload the page to try again.
            </p>
          ) : rows.length === 0 ? (
            <EmptyState
              icon="search"
              title={`No ${label}s match`}
              description="Change the search or the filters, or clear them all."
              action={<ClearFilters />}
            />
          ) : (
            <TeamList rows={rows} role={role} areaHead={AREA_HEAD[role] ?? null} />
          )}
          <ListPager
            basePath={BASE}
            params={params}
            page={page}
            shown={shown}
            rows={rows.length}
            total={total}
            hasMore={hasMore}
          />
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
  if (error) console.error(`[team] ${what} count failed: ${error.code}`);
  return error ? null : (n ?? 0);
}
