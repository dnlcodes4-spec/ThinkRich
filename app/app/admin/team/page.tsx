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
export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string }>;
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
  // RLS scopes this to the caller's own scope; filter to the level being viewed.
  const { data: team } = await supabase
    .from("profiles")
    .select("id, full_name, status, state_id, lga_id, ward_id, polling_unit_id")
    .eq("role", shown)
    .order("full_name");
  const rows = team ?? [];

  const ids = geo ? [...new Set(rows.map((r) => r[geo.col]).filter((v): v is string => !!v))] : [];
  const { data: names } = geo && ids.length
    ? await supabase.from(geo.table).select("id, name").in("id", ids)
    : { data: [] };
  const nameById = new Map((names ?? []).map((n) => [n.id, n.name]));

  const label = roleLabel(shown);
  const activeCount = rows.filter((r) => r.status === "active").length;

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">
        Your <span className="capitalize">{label}s</span>
      </h1>
      <p className="mt-1 text-sm text-muted">
        {activeCount} active. Deactivating one blocks their sign-in immediately.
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

      {rows.length === 0 ? (
        <div className="mt-10">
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
    </main>
  );
}
