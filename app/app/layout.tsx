import { Suspense } from "react";
import type { PartnerKind } from "@/lib/partners";
import { createClient } from "@/lib/supabase/server";
import { getCaller } from "@/lib/auth/caller";
import { roleLabel } from "@/lib/terms";
import { AppHeader } from "@/components/app-shell/app-header";
import { BottomNav } from "@/components/app-shell/bottom-nav";
import { Sidebar } from "@/components/app-shell/sidebar";
import { NavProgress } from "@/components/app-shell/nav-progress";
import { navForRole } from "@/components/app-shell/nav";
import { ServiceWorkerRegistrar } from "@/components/pwa/service-worker-registrar";
import { ChangePasswordPrompt } from "@/components/account/change-password-prompt";
import { needsPasswordChange } from "@/lib/must-change-password";
import { VinPrompt } from "@/components/account/vin-prompt";
import { CompleteMembershipPrompt } from "@/components/account/complete-membership-prompt";
import { CommunityLinks } from "@/components/community-links";

// The app shell wraps every /app/* route: a desktop sidebar + mobile bottom bar
// driven by the caller's role, and a header with notifications + account menu.
// Nav destinations mirror RLS (a member never sees admin links) but are not the
// control; RLS is (ADR-0005). The proxy guarantees an authenticated user here.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  // Shared with the page through React cache, so the shell and the page can no
  // longer disagree about who is signed in. On a lookup error the shell renders
  // without role-specific nav; the page gets the same result and throws into
  // app/app/error.tsx (an error here in the layout would skip that boundary).
  const caller = await getCaller();
  const user = caller.status === "ok" || caller.status === "no_profile" ? caller.user : null;
  const profile = caller.status === "ok" ? caller.profile : null;

  // A partner admin's nav depends on the partner's kind: a community partner is
  // trimmed (no Team, no "Give app access"). And any partner staff account is
  // walled off entirely while the partner is inactive (T-106). One extra query,
  // only for someone who carries a partner_id.
  let partnerKind: PartnerKind | undefined;
  let partnerSuspended = false;
  // A failed or empty read is not "active". It hides the nav (fail closed)
  // without claiming the organisation is suspended. Writes are blocked in the
  // database either way (block_inactive_partner_write); this is the shell.
  let partnerUnknown = false;
  // Only partner STAFF need this: `partnerKind` drives nav for a partner_admin,
  // and the suspension wall is for staff (members keep their login and card when
  // their partner is deactivated, CR-0026). A partner member pays no query.
  if (profile?.partner_id && profile.role !== "member") {
    const { data: partner, error: partnerErr } = await supabase
      .from("partners")
      .select("kind, status")
      .eq("id", profile.partner_id)
      .maybeSingle();
    if (partnerErr || !partner) {
      if (partnerErr) console.error(`[layout] partner read failed: ${partnerErr.code}`);
      partnerUnknown = true;
    } else {
      partnerKind = partner.kind;
      partnerSuspended = partner.status === "inactive";
    }
  }

  // A staff account (any non-member role) with no voter's card can't be `active`
  // (CR-0009), which silently blocks every RLS check gated on active status.
  // Prompt them to add it. Members carry their VIN on the member record instead.
  const needsVin = Boolean(profile && profile.role !== "member" && !profile.vin_id);

  // Everyone is a member (CR-0014). A staff account with no membership record yet
  // is nudged to complete their own membership (home registration + card). This
  // supersedes the VIN prompt for staff, since completing membership also sets the
  // profile VIN and activates the account.
  // A failed read must not become "has no membership": that would nag a staff
  // member to register themselves again. Only a successful empty read prompts.
  const { data: memberRow, error: memberErr } = user
    ? await supabase.from("members").select("id").eq("user_id", user.id).maybeSingle()
    : { data: null, error: null };
  if (memberErr) console.error(`[layout] own member read failed: ${memberErr.code}`);
  const needsMembership = Boolean(profile && profile.role !== "member" && !memberErr && !memberRow);

  const { count: unread, error: unreadErr } = user
    ? await supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .is("read_at", null)
    : { count: 0, error: null };
  if (unreadErr) console.error(`[layout] unread count failed: ${unreadErr.code}`);

  const items = navForRole(profile?.role, partnerKind);

  return (
    // Think-Winners brand tokens (navy + gold, ADR-0008). Without this the whole
    // dashboard inherits the ThinkRich umbrella's ink + green from :root, which
    // is what it was doing after CR-0008 moved these screens to their own origin.
    <div data-brand="think-winners" className="flex min-h-svh flex-1">
      {/* Suspense: NavProgress reads useSearchParams, which otherwise opts the
          whole shell into client rendering. */}
      <Suspense fallback={null}>
        <NavProgress />
      </Suspense>
      {/* The sidebar precedes the content in the DOM, so keyboard users get a
          way past it. Hidden until focused. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-md focus:bg-primary focus:px-4 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to content
      </a>
      {partnerSuspended || partnerUnknown ? null : (
        <Sidebar items={items} name={profile?.full_name ?? ""} roleLabel={roleLabel(profile?.role)} />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          name={profile?.full_name ?? ""}
          roleLabel={roleLabel(profile?.role)}
          email={user?.email ?? ""}
          unread={unread ?? 0}
        />
        <div id="main-content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
          {partnerSuspended ? (
            <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
              <h1 className="font-display text-xl font-semibold tracking-tight text-foreground">
                Your organisation is suspended
              </h1>
              <p className="mt-3 text-sm text-muted">
                This partner organisation has been deactivated by the platform owner. You can still
                sign in, but registering members and creating accounts is paused until it is
                reactivated. Please contact the platform owner.
              </p>
            </main>
          ) : (
            children
          )}
        </div>
        {/* Promote the movement's social pages on every dashboard and the members
            app (CR-0012). Desktop shows these in the sidebar; this slim footer is
            the mobile equivalent, where the sidebar is hidden. */}
        {partnerSuspended ? null : (
          <footer className="border-t border-border px-4 py-3 sm:px-6 lg:hidden">
            <CommunityLinks />
          </footer>
        )}
        {partnerSuspended ? null : <BottomNav items={items} />}
        {/* One prompt at a time, in priority order, so modals never stack:
            password first (still on the temp one), then completing membership
            (CR-0014, which also sets the VIN), then the VIN-only fallback for a
            staff account that has a membership but somehow no profile VIN. */}
        {partnerSuspended ? null : needsPasswordChange(user?.app_metadata) ? (
          <ChangePasswordPrompt />
        ) : needsMembership ? (
          <CompleteMembershipPrompt />
        ) : needsVin ? (
          <VinPrompt />
        ) : null}
      </div>
      {/* Scoped to the app shell, not the root layout: after the two-origin
          split (CR-0008) the root layout also renders the umbrella landing,
          which is not installable. */}
      <ServiceWorkerRegistrar />
    </div>
  );
}
