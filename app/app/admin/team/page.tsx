import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient } from "@/lib/supabase/server";
import { requireCaller } from "@/lib/auth/caller";
import { isChangeableRole, manageableRoles, type Role } from "@/app/app/admin/new-account/tiers";
import { roleLabel } from "@/lib/terms";
import { ChangeRoleButton } from "./change-role-button";
import { setAdminStatus } from "./actions";
import { DeleteAccountButton } from "./delete-account";
import { Button } from "@/components/ui/button";
import { chipClasses } from "@/components/ui/chip";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { LevelSelect } from "./level-select";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";
import { Pager } from "@/components/admin/pager";
import {
  PAGE_SIZE,
  sanitizeQuery,
  buildSearchOr,
  takePage,
  resolveGeoFilter,
  buildQuery,
  type GeoFilter,
} from "@/lib/admin-list";

export const metadata: Metadata = {
  title: "Team",
  robots: { index: false, follow: false },
};

// The geography column + table for a managed role (all subordinates share a level).
const GEO: Partial<Record<Role, { col: "state_id" | "lga_id" | "ward_id" | "polling_unit_id"; table: "states" | "lgas" | "wards" | "polling_units" }>> = {
  state_admin: { col: "state_id", table: "states" },
  lg_admin: { col: "lga_id", table: "lgas" },
  ward_admin: { col: "ward_id", table: "wards" },
  unit_coordinator: { col: "polling_unit_id", table: "polling_units" },
  leader: { col: "polling_unit_id", table: "polling_units" },
};

// An admin views + deactivates the tier directly below them, within their scope.
// The NATIONAL ADMIN is not scoped: they manage every level, so they get a level
// picker instead of a single fixed tier.
const DEPTH: Record<"state_id" | "lga_id" | "ward_id" | "polling_unit_id", "state" | "lga" | "ward" | "polling_unit"> = {
  state_id: "state",
  lga_id: "lga",
  ward_id: "ward",
  polling_unit_id: "polling_unit",
};
const GEO_RANK = { state: 0, lga: 1, ward: 2, polling_unit: 3 } as const;
const depthReaches = (max: keyof typeof GEO_RANK, level: keyof typeof GEO_RANK) =>
  GEO_RANK[level] <= GEO_RANK[max];

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{
    level?: string;
    q?: string;
    state?: string;
    lga?: string;
    ward?: string;
    pu?: string;
    page?: string;
  }>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();
  const { profile: me } = await requireCaller();
  const roles = manageableRoles(me.role as Role);

  // A community partner has one admin and a member list, with no sub-accounts to
  // manage. Political partners keep the full team view.
  if (me.role === "partner_admin" && me.partner_id) {
    const { data: partner } = await supabase
      .from("partners")
      .select("kind")
      .eq("id", me.partner_id)
      .maybeSingle();
    if (partner?.kind === "community") {
      return (
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-6 py-16">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Team</h1>
          <p className="text-sm text-muted">
            A community partner has one admin and a member list; there are no sub-accounts to manage.
          </p>
          <Link href="/app" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline lg:min-h-0">
            Back to your area
          </Link>
        </main>
      );
    }
  }

  if (roles.length === 0) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-6 py-16">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Team</h1>
        <p className="text-sm text-muted">Your role does not manage a team.</p>
        <Link href="/app" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline lg:min-h-0">
          Back to your area
        </Link>
      </main>
    );
  }

  const shown = roles.find((r) => r === sp.level) ?? roles[0];
  // super_admin and national_admin are unscoped (no geography), so a managed tier
  // may have no GEO entry; those rows render without an area column.
  const geo = GEO[shown];

  // Filters (CR-0028): name search, geographic scope (capped at the shown tier's
  // own level, since that is as deep as those rows reach), and pagination.
  const q = sanitizeQuery(sp.q);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const locked: GeoFilter = {
    state_id: me.state_id ?? undefined,
    lga_id: me.lga_id ?? undefined,
    ward_id: me.ward_id ?? undefined,
    polling_unit_id: me.polling_unit_id ?? undefined,
  };
  const geoChosen = resolveGeoFilter(locked, {
    state_id: sp.state,
    lga_id: sp.lga,
    ward_id: sp.ward,
    polling_unit_id: sp.pu,
  });
  const maxDepth = geo ? DEPTH[geo.col] : undefined; // unscoped tiers have no geo to filter
  const showGeo = Boolean(maxDepth) && !me.polling_unit_id;

  // RLS scopes this to the caller's own scope; filter to the level being viewed.
  const offset = (page - 1) * PAGE_SIZE;
  let teamQuery = supabase
    .from("profiles")
    .select("id, full_name, status, state_id, lga_id, ward_id, polling_unit_id")
    .eq("role", shown);
  const searchOr = buildSearchOr(q, ["full_name"]);
  if (searchOr) teamQuery = teamQuery.or(searchOr);
  // Apply geo filters only to the levels this tier actually populates.
  if (geo && geoChosen.state_id && DEPTH.state_id) teamQuery = teamQuery.eq("state_id", geoChosen.state_id);
  if (geo && geoChosen.lga_id && depthReaches(DEPTH[geo.col], "lga")) teamQuery = teamQuery.eq("lga_id", geoChosen.lga_id);
  if (geo && geoChosen.ward_id && depthReaches(DEPTH[geo.col], "ward")) teamQuery = teamQuery.eq("ward_id", geoChosen.ward_id);
  if (geo && geoChosen.polling_unit_id && depthReaches(DEPTH[geo.col], "polling_unit"))
    teamQuery = teamQuery.eq("polling_unit_id", geoChosen.polling_unit_id);
  const { data: team } = await teamQuery.order("full_name").range(offset, offset + PAGE_SIZE);
  const { page: rows, hasMore } = takePage(team ?? []);

  const ids = geo ? [...new Set(rows.map((r) => r[geo.col]).filter((v): v is string => !!v))] : [];
  const { data: names } = geo && ids.length
    ? await supabase.from(geo.table).select("id, name").in("id", ids)
    : { data: [] };
  const nameById = new Map((names ?? []).map((n) => [n.id, n.name]));

  const label = roleLabel(shown);
  const anyFilter = Boolean(q || geoChosen.state_id || geoChosen.lga_id || geoChosen.ward_id || geoChosen.polling_unit_id);
  const pagerParams = buildQuery({
    level: shown,
    q,
    state: geoChosen.state_id,
    lga: geoChosen.lga_id,
    ward: geoChosen.ward_id,
    pu: geoChosen.polling_unit_id,
  });

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">
        Your <span className="capitalize">{label}s</span>
      </h1>
      <p className="mt-1 text-sm text-muted">
        Deactivating one blocks their sign-in immediately.
      </p>

      {roles.length > 1 ? (
        <>
          <div className="mt-5 lg:hidden">
            <LevelSelect current={shown} levels={roles.map((r) => ({ value: r, label: `${roleLabel(r)}s` }))} />
          </div>
          <nav className="mt-5 hidden flex-wrap gap-2 lg:flex" aria-label="Leadership level">
            {roles.map((r) => (
              <Link
                key={r}
                href={`/app/admin/team?level=${r}`}
                aria-current={r === shown ? "page" : undefined}
                className={chipClasses(r === shown, "capitalize")}
              >
                {roleLabel(r)}s
              </Link>
            ))}
          </nav>
        </>
      ) : null}

      <AdminFilterBar
        basePath="/app/admin/team"
        current={{ q, ...geoChosen }}
        locked={locked}
        searchPlaceholder={`Search ${label}s by name`}
        showGeo={showGeo}
        maxDepth={maxDepth}
        hiddenFields={{ level: shown }}
        hasActiveFilters={anyFilter}
      />

      {rows.length === 0 ? (
        <div className="mt-10">
          {anyFilter ? (
            <EmptyState title={`No ${label}s match your filters`} description="Adjust or clear the search or area above." />
          ) : (
            <EmptyState
              title={`No ${label}s yet`}
              action={
                <Link
                  href="/app/admin/new-account"
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline lg:min-h-0"
                >
                  Create one
                </Link>
              }
            />
          )}
        </div>
      ) : (
        <ul className="mt-8 divide-y divide-border rounded-card border border-border">
          {rows.map((r) => {
            const inactive = r.status !== "active";
            return (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                {/* The delete panel expands to full width below the row. */}
                <div className="flex min-w-0 flex-1 basis-full items-start justify-between gap-3 lg:basis-0 lg:items-center">
                  <div className="min-w-0">
                    <p className="text-sm font-medium break-words text-foreground">{r.full_name}</p>
                    <p className="text-xs break-words text-muted">
                      {geo ? (nameById.get(r[geo.col] ?? "") ?? "No area set") : "Whole country"}
                    </p>
                  </div>
                  <span
                    className={
                      inactive
                        ? "shrink-0 rounded-full border border-border bg-surface-muted px-2.5 py-1 text-xs font-bold text-muted"
                        : "shrink-0 rounded-full border border-success/30 bg-success-soft px-2.5 py-1 text-xs font-bold text-success"
                    }
                  >
                    {inactive ? "Inactive" : "Active"}
                  </span>
                </div>
                <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
                  <form action={setAdminStatus}>
                    <input type="hidden" name="profile_id" value={r.id} />
                    <input type="hidden" name="active" value={inactive ? "true" : "false"} />
                    {inactive ? (
                      <Button type="submit" size="sm">
                        Reactivate
                      </Button>
                    ) : (
                      <ConfirmSubmit
                        label="Deactivate"
                        question={`Deactivate ${r.full_name}? They can no longer sign in.`}
                        confirmLabel="Yes, deactivate"
                      />
                    )}
                  </form>
                  <ChangeRoleButton
                    id={r.id}
                    name={r.full_name}
                    currentRole={shown}
                    options={roles.filter(isChangeableRole)}
                  />
                  <DeleteAccountButton id={r.id} name={r.full_name} />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {rows.length > 0 ? (
        <Pager basePath="/app/admin/team" params={pagerParams} page={page} hasMore={hasMore} />
      ) : null}
    </main>
  );
}
