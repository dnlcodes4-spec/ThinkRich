import { createClient } from "@/lib/supabase/server";
import { CommunityLinks } from "@/components/community-links";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { buttonClasses } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { CANDIDATE_PHOTOS_BUCKET, type Candidacy } from "@/lib/offices";
import { placeLine } from "@/lib/person-search";
import { memberStatusLabel } from "@/lib/terms";
import { BackedCandidates, type BackedCandidate } from "./backed-candidates";
import { fetchOwnMember, type OwnMember, type Supabase } from "./data";
import { HomeHeading } from "./home-heading";

export async function MemberHome({ userId, firstName }: { userId: string; firstName: string }) {
  const supabase = await createClient();
  const { member: me, failed } = await fetchOwnMember(supabase, userId);
  const backed = me ? await backedWhereTheyLive(supabase, me) : null;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 md:px-6 lg:gap-8 lg:py-12">
      <HomeHeading
        title={firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        sub={
          me
            ? `Your membership is ${memberStatusLabel(me.status).toLowerCase()}.`
            : failed
              ? "Your membership could not be loaded. Reload the page to try again."
              : "There is no membership on this account yet."
        }
      />
      <div className="grid gap-8 lg:grid-cols-[27.5rem_minmax(0,1fr)] lg:items-start lg:gap-12">
        <div className="flex flex-col gap-6">
          {me ? <MembershipCard member={me} /> : null}
          <InstallPrompt />
          {/* On a phone these come last, from the layout (see data-own-community there). */}
          <div data-own-community className="max-lg:hidden">
            <CommunityLinks />
          </div>
        </div>
        {/* Without a membership there is no area to choose candidates for. */}
        {me || failed ? <BackedCandidates candidates={backed} /> : null}
      </div>
    </main>
  );
}

function MembershipCard({ member }: { member: OwnMember }) {
  return (
    <section aria-label="Your membership" className="rounded-card bg-primary p-6 text-primary-foreground">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-base">Membership number</h2>
        <StatusPill status={member.status} />
      </div>
      {/* Gold is kept for the logo and this number. */}
      <p className="mt-4 font-mono text-2xl font-semibold tracking-wide break-words text-gold-200 lg:mt-6">
        {member.membership_number}
      </p>
      <div className="mt-4 flex items-end justify-between gap-4 lg:mt-6">
        <div className="min-w-0 text-base">
          <p className="break-words">{member.full_name}</p>
          <p className="text-sm text-nav-active">
            {placeLine(member.wards?.name, member.lgas?.name, member.states?.name)}
          </p>
        </div>
        {/* The route refuses a paused or removed membership, so no dead button. */}
        {member.status === "active" ? (
          <a
            href={`/app/members/${member.id}/card`}
            className={buttonClasses({
              variant: "secondary",
              className: "shrink-0 border-transparent text-primary focus-visible:outline-white",
            })}
          >
            Download card
          </a>
        ) : null}
      </div>
    </section>
  );
}

/** The movement's own choice for each seat, closest to home first. */
async function backedWhereTheyLive(supabase: Supabase, me: OwnMember): Promise<BackedCandidate[] | null> {
  const [rows, offices, parties] = await Promise.all([
    supabase.rpc("candidacies_for_geography", {
      p_state_id: me.state_id ?? undefined,
      p_lga_id: me.lga_id ?? undefined,
      p_ward_id: me.ward_id ?? undefined,
    }),
    supabase.from("office_types").select("id, key, title, sort_order").eq("is_active", true),
    supabase.from("parties").select("id, name"),
  ]);
  const failed = rows.error ?? offices.error ?? parties.error;
  if (failed) {
    console.error(`[home] backed candidates failed: ${failed.code}`);
    return null;
  }
  const officeOf = new Map((offices.data ?? []).map((o) => [o.id, o]));
  const partyOf = new Map((parties.data ?? []).map((p) => [p.id, p.name]));
  return ((rows.data ?? []) as Candidacy[])
    .flatMap((c) => {
      const office = officeOf.get(c.office_type_id);
      return c.is_endorsed && c.is_published && office ? [{ c, office }] : [];
    })
    // The catalogue runs from President down to Councillor.
    .sort((a, b) => b.office.sort_order - a.office.sort_order)
    .map(({ c, office }) => ({
      id: c.id,
      name: c.full_name,
      office: office.title,
      officeKey: office.key,
      party: c.party_id ? (partyOf.get(c.party_id) ?? null) : null,
      photoUrl: c.photo_url
        ? supabase.storage.from(CANDIDATE_PHOTOS_BUCKET).getPublicUrl(c.photo_url).data.publicUrl
        : null,
    }));
}

