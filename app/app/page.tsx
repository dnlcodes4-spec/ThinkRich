import { redirect } from "next/navigation";
import { getCaller, CallerLookupError } from "@/lib/auth/caller";
import { isCoordinator } from "@/lib/terms";
import { CoordinatorHome } from "@/components/home/coordinator-home";
import { LeaderHome } from "@/components/home/leader-home";
import { MemberHome } from "@/components/home/member-home";

// Protected landing: one home per kind of user. The proxy redirects signed-out
// users to /login before this renders; the page still resolves the caller
// itself (getCaller), because the proxy is an optimistic check, not the
// authorization boundary (RLS is, ADR-0005). Every query is RLS-scoped.
export default async function AppHome() {
  // A failed lookup must not pick a dashboard: it used to fall through to
  // `?? "member"`, showing a super admin the member home (2026-12-16).
  const caller = await getCaller();
  if (caller.status === "error") throw new CallerLookupError(caller.stage, caller.code);
  if (caller.status === "signed_out") redirect("/login");
  // A signed-in user always has a readable profile row (RLS lets everyone read
  // their own), so a missing one is a fault, not a reason to pick "member".
  if (caller.status === "no_profile") throw new CallerLookupError("profile", "no_profile");
  const { user, profile } = caller;
  const firstName = (profile.full_name ?? "").trim().split(/\s+/)[0];

  if (profile.role === "leader") return <LeaderHome userId={user.id} firstName={firstName} />;
  if (isCoordinator(profile.role)) return <CoordinatorHome profile={profile} firstName={firstName} />;
  return <MemberHome userId={user.id} firstName={firstName} />;
}
