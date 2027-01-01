import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading, PageMain } from "@/components/app-shell/page";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireCaller } from "@/lib/auth/caller";
import { UNIT_ADDERS, WARD_ADDERS } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { NewAccountForm } from "./new-account-form";
import { provisionableRoles, type Role, type Scope } from "./tiers";

export const metadata: Metadata = {
  title: "Give app access",
  robots: { index: false, follow: false },
};

// Anyone above leader may create ANY role that ranks below them (CR-0009 §3.2),
// which is what `profiles_insert` has always permitted. WHERE is bounded by the
// caller's own area; a national coordinator has none, so they reach the whole
// country. The Server Action checks both again (the service role bypasses RLS).
export default async function NewAccountPage() {
  // A failed lookup throws, so it never reads as "your role cannot" (2026-12-16).
  const { profile: me } = await requireCaller();
  const supabase = await createClient();

  // A partner admin carries no area of their own, but the database refuses any
  // account outside their organisation's state (0046). So that state is settled.
  const { data: partner, error } = me.partner_id
    ? await supabase.from("partners").select("scope_state_id, kind").eq("id", me.partner_id).maybeSingle()
    : { data: null, error: null };
  if (error) throw new Error(`Could not load the partner organisation (${error.code})`);

  const roles = provisionableRoles(me.role as Role);
  const community = partner?.kind === "community";
  if (roles.length === 0 || community) {
    return (
      <PageMain>
        <PageHeading title="Give app access" />
        <EmptyState
          icon="access"
          title={community ? "A community partner has one account" : "Your role cannot give app access"}
          description={
            community
              ? "You can register members, but there are no other accounts to set up."
              : "Ask your coordinator to set up the account."
          }
          action={
            <Link href="/app" className={buttonClasses({ variant: "secondary" })}>
              Go to Home
            </Link>
          }
        />
      </PageMain>
    );
  }

  const scope: Scope = {
    state_id: me.state_id ?? partner?.scope_state_id ?? null,
    lga_id: me.lga_id,
    ward_id: me.ward_id,
    polling_unit_id: me.polling_unit_id,
  };
  return (
    <PageMain>
      <PageHeading
        title="Give app access"
        sub="Set up a new account for someone in your team. They sign in with a temporary password that you give them."
      />
      <NewAccountForm
        roles={roles}
        scope={scope}
        area={await areaName(supabase, scope)}
        canAddWard={WARD_ADDERS.includes(me.role as Role)}
        canAddUnit={UNIT_ADDERS.includes(me.role as Role)}
      />
    </PageMain>
  );
}

/** The caller's own area in words, for a role that needs nothing narrower. */
async function areaName(supabase: Awaited<ReturnType<typeof createClient>>, scope: Scope): Promise<string | null> {
  const [table, id] = scope.polling_unit_id
    ? (["polling_units", scope.polling_unit_id] as const)
    : scope.ward_id
      ? (["wards", scope.ward_id] as const)
      : scope.lga_id
        ? (["lgas", scope.lga_id] as const)
        : (["states", scope.state_id] as const);
  if (!id) return null;
  const { data, error } = await supabase.from(table).select("name").eq("id", id).maybeSingle();
  if (error) console.error(`[new-account] area name failed: ${error.code}`);
  return data?.name ?? null;
}
