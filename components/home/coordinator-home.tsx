import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { CallerProfile } from "@/lib/auth/caller";
import { getCallerPartner } from "@/lib/auth/partner";
import { PageMain } from "@/components/app-shell/page";
import { buttonClasses } from "@/components/ui/button";
import { Icon } from "@/components/app-shell/icons";
import { NigeriaMap, type StateDatum } from "@/components/map/nigeria-map";
import { daysAgo } from "@/lib/dates";
import { counted, joinedLine } from "@/lib/home";
import { placeLine } from "@/lib/person-search";
import { ROLE_RANK, isNationalTier, isPartnerScoped } from "@/lib/roles";
import { countOf, fetchOwnMember, type Supabase } from "./data";
import { HomeHeading } from "./home-heading";
import { PhoneRegister } from "./home-main";
import { NewestPeople } from "./newest-people";
import { SummaryStrip, membershipItem, unreadItem } from "./summary-strip";

export async function CoordinatorHome({ profile, firstName }: { profile: CallerProfile; firstName: string }) {
  const supabase = await createClient();
  const national = isNationalTier(profile.role);
  const partner = isPartnerScoped(profile.role);
  const partnerInfo = partner ? await getCallerPartner() : null;
  // A community partner has members, not voters, and no correction requests.
  const community = partnerInfo?.state === "active" && partnerInfo.kind === "community";
  const noun = community ? "member" : "voter";

  const joinedShown = profile.role !== "national_admin";

  // Every count runs under the caller's RLS, so it covers their area only.
  const inScope = () =>
    supabase.from("members").select("id", { count: "exact", head: true }).neq("status", "deleted");

  const [own, total, joined, noEmail, pending, area, newest, states] = await Promise.all([
    fetchOwnMember(supabase, profile.id),
    // A partner is told how many they brought in, which is their members. The
    // scope total would add their own staff, so a new partner would start at 1.
    national ? nationwideTotal(supabase) : partner ? countOf("people", inScope()) : totalInScope(supabase),
    // The National Coordinator's headline includes partner organisations, whose
    // members RLS hides from this count. No figure is better than a short one.
    !joinedShown ? null : countOf("joined", inScope().gte("created_at", daysAgo(30))),
    national ? null : countOf("no email", inScope().is("email", null).is("user_id", null)),
    community
      ? null
      : countOf(
          "correction requests",
          supabase.from("change_requests").select("*", { count: "exact", head: true }).eq("status", "pending"),
        ),
    national || partner ? null : areaPhrase(supabase, profile),
    national ? null : newestInScope(supabase, partner),
    national ? statesData(supabase) : null,
  ]);

  const where = partner ? "brought in" : national ? "in the movement" : (area ?? "in your area");
  const open = states?.filter((s) => s.active).length ?? 0;
  const unread =
    own.failed ||
    (joinedShown && joined === null) ||
    (!national && noEmail === null) ||
    (!community && pending === null);
  // The roles review_change_request (0062) accepts: State Coordinators and up.
  const canDecide = ROLE_RANK[profile.role] <= ROLE_RANK.state_admin;

  return (
    <PageMain>
      <HomeHeading
        title={
          total === null
            ? firstName
              ? `Welcome back, ${firstName}`
              : "Welcome back"
            : `${counted(total, "person", "people")} ${where}`
        }
        sub={
          total === null
            ? "The total could not be loaded. Reload the page to try again."
            : joined !== null
              ? joinedLine(joined)
              : !joinedShown
                ? "Partner organisations are included in this total."
                : undefined
        }
        action={
          <Link href="/app/notifications" className={buttonClasses({ variant: "secondary" })}>
            <Icon name="announce" className="size-4.5" />
            Send announcement
          </Link>
        }
      />
      <PhoneRegister label={`Register a ${noun}`} />
      <SummaryStrip
        items={[
          ...(pending !== null
            ? [
                {
                  key: "requests",
                  title: pending === 0 ? "No correction requests" : counted(pending, "correction request", "correction requests"),
                  detail: pending === 0 ? "Nothing is waiting" : canDecide ? "Waiting for you" : "Waiting for a State Coordinator",
                  link: { href: "/app/corrections", label: pending > 0 && canDecide ? "Review" : "See all" },
                },
              ]
            : []),
          ...(states && states.length > 0
            ? [
                {
                  key: "states",
                  title: `${open} of ${states.length} states`,
                  detail: "Open for registration",
                  link: { href: "/app/admin/states", label: "Manage states" },
                },
              ]
            : []),
          ...(noEmail
            ? [
                {
                  key: "no-email",
                  title: `${counted(noEmail, noun, `${noun}s`)} ${noEmail === 1 ? "has" : "have"} no email`,
                  detail: "Cannot sign in to the app",
                  link: { href: "/app/members?filter=no-email", label: "See them" },
                },
              ]
            : []),
          ...membershipItem(own.member),
          ...unreadItem(unread),
          {
            key: "announce",
            title: "Send announcement",
            link: { href: "/app/notifications", label: "" },
            only: "phone" as const,
          },
        ]}
      />
      {national ? (
        states ? (
          <NigeriaMap data={states} />
        ) : (
          <p className="text-base text-muted">The map could not be loaded. Reload the page to try again.</p>
        )
      ) : (
        <NewestPeople
          people={newest}
          noun={noun}
          show="date"
          seeAll={`See all ${noun}s`}
          emptyText={
            community
              ? "Register your first member and they will appear here."
              : "People appear here as soon as they are registered."
          }
        />
      )}
    </PageMain>
  );
}

// "Everyone in the movement" (CR-0014): members plus staff without a member
// record yet, each once. Counted in the database (0059) under the caller's RLS.
async function totalInScope(supabase: Supabase): Promise<number | null> {
  const { data, error } = await supabase.rpc("movement_total_in_scope");
  if (error) {
    console.error(`[home] movement_total_in_scope failed: ${error.code}`);
    return null;
  }
  return Number(data ?? 0);
}

// CR-0026 §1: RLS hides partner members from a National Coordinator, but the
// national headline must count them, so this function crosses the partition.
async function nationwideTotal(supabase: Supabase): Promise<number | null> {
  const { data, error } = await supabase.rpc("movement_member_count");
  if (error) {
    console.error(`[home] movement_member_count failed: ${error.code}`);
    return null;
  }
  return Number(data ?? 0);
}

// "in Lagos", "in Oregun ward". A polling unit's name is a full address, too
// long for a headline.
async function areaPhrase(supabase: Supabase, p: CallerProfile): Promise<string | null> {
  const [table, id, after] =
    p.role === "state_admin"
      ? (["states", p.state_id, ""] as const)
      : p.role === "lg_admin"
        ? (["lgas", p.lga_id, ""] as const)
        : p.role === "ward_admin"
          ? (["wards", p.ward_id, " ward"] as const)
          : ([null, null, ""] as const);
  if (!table) return p.role === "unit_coordinator" ? "in your polling unit" : null;
  if (!id) return null;
  const { data, error } = await supabase.from(table).select("name").eq("id", id).maybeSingle();
  if (error) console.error(`[home] area name failed: ${error.code}`);
  return data ? `in ${data.name}${after}` : null;
}

async function newestInScope(supabase: Supabase, withState: boolean) {
  const { data, error } = await supabase
    .from("members")
    .select("id, full_name, membership_number, status, created_at, wards(name), lgas(name), states(name)")
    .neq("status", "deleted")
    .order("created_at", { ascending: false })
    .limit(5);
  if (error) {
    console.error(`[home] newest people failed: ${error.code}`);
    return null;
  }
  return (data ?? []).map((m) => ({
    id: m.id,
    full_name: m.full_name,
    membership_number: m.membership_number,
    status: m.status,
    created_at: m.created_at,
    place: placeLine(m.wards?.name, m.lgas?.name, withState ? m.states?.name : null),
  }));
}

// People and leaders in each state (movement_by_state, 0059): members plus
// staff placed by their assigned state. National staff have no state and partner
// members stay behind the partition wall, so the states can add up to less than
// the headline.
async function statesData(supabase: Supabase): Promise<StateDatum[] | null> {
  const [states, counts] = await Promise.all([
    supabase.from("states").select("id, code, name, is_active"),
    supabase.rpc("movement_by_state"),
  ]);
  if (states.error || counts.error) {
    console.error(`[home] states failed: ${states.error?.code ?? counts.error?.code}`);
    return null;
  }
  const byState = new Map((counts.data ?? []).map((r) => [r.state_id, r] as const));
  return (states.data ?? []).map((s) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    members: Number(byState.get(s.id)?.people ?? 0),
    leaders: Number(byState.get(s.id)?.leaders ?? 0),
    active: !!s.is_active,
  }));
}
