import { createClient } from "@/lib/supabase/server";
import { PageMain } from "@/components/app-shell/page";
import { CopyButton } from "@/components/ui/copy-button";
import { FIRST_GOAL, cannotSignInDetail, counted, leaderHeadline, number } from "@/lib/home";
import { countOf, fetchOwnMember } from "./data";
import { GoalBar } from "./goal-bar";
import { HomeHeading } from "./home-heading";
import { PhoneRegister } from "./home-main";
import { NewestPeople } from "./newest-people";
import { SummaryStrip, membershipItem, unreadItem } from "./summary-strip";

export async function LeaderHome({ userId, firstName }: { userId: string; firstName: string }) {
  const supabase = await createClient();
  // Paused voters count, removed ones do not. Nor does a leader who filled in
  // their own membership: they are not one of their own first ten (CR-0035).
  const others = `user_id.is.null,user_id.neq.${userId}`;
  const mine = () =>
    supabase
      .from("members")
      .select("*", { count: "exact", head: true })
      .eq("registered_by", userId)
      .or(others)
      .neq("status", "deleted");

  const [own, count, noLogin, noEmail, recent, code] = await Promise.all([
    fetchOwnMember(supabase, userId),
    countOf("voters", mine()),
    countOf("voters without a login", mine().is("user_id", null)),
    countOf("voters without an email", mine().is("user_id", null).is("email", null)),
    supabase
      .from("members")
      .select("id, full_name, membership_number, status, created_at")
      .eq("registered_by", userId)
      .or(others)
      .neq("status", "deleted")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.from("leader_kym_codes").select("code").eq("leader_id", userId).maybeSingle(),
  ]);
  if (recent.error) console.error(`[home] newest voters failed: ${recent.error.code}`);
  if (code.error) console.error(`[home] own leader code failed: ${code.error.code}`);

  const head =
    count === null
      ? {
          title: firstName ? `Welcome back, ${firstName}` : "Welcome back",
          sub: "Your voter count could not be loaded. Reload the page to try again.",
        }
      : leaderHeadline(count, firstName);

  return (
    <PageMain>
      <HomeHeading {...head} />
      {/* Past ten the bar goes away and the count keeps rising. */}
      {count !== null && count < FIRST_GOAL ? <GoalBar count={count} /> : null}
      <PhoneRegister label="Register a voter" />
      <SummaryStrip
        items={[
          ...(noLogin
            ? [
                {
                  key: "sign-in",
                  title: `${counted(noLogin, "voter", "voters")} cannot sign in`,
                  detail: noEmail === null ? undefined : cannotSignInDetail(noLogin, noEmail),
                  link: { href: "/app/members?filter=no-login", label: "See them" },
                },
              ]
            : []),
          ...membershipItem(own.member),
          ...(code.data
            ? [
                {
                  key: "code",
                  title: "Your leader code",
                  detail: <span className="font-mono">{code.data.code}</span>,
                  control: <CopyButton value={code.data.code} what="leader code" />,
                  // A phone has it one tap away, on the Verify tab.
                  only: "computer" as const,
                },
              ]
            : []),
          ...unreadItem(noLogin === null || own.failed || !!code.error),
        ]}
      />
      <NewestPeople
        people={recent.error ? null : (recent.data ?? [])}
        noun="voter"
        show="status"
        seeAll={count ? `See all ${number(count)}` : "See all voters"}
        emptyText="Register your first voter and they will appear here."
      />
    </PageMain>
  );
}
