import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireCaller } from "@/lib/auth/caller";
import { tryCreateAdminClient } from "@/lib/supabase/admin";
import { StatusPill, type MemberStatus } from "@/components/ui/status-pill";
import { isNationalTier, isPartnerScoped, roleLabel } from "@/lib/terms";
import { PageHeading, PageMain } from "@/components/app-shell/page";
import { Icon } from "@/components/app-shell/icons";
import { getCallerPartner } from "@/lib/auth/partner";
import { shortDate } from "@/lib/dates";
import { placeLine } from "@/lib/person-search";
import { fieldLabel } from "../change-request-fields";
import { reviewChangeRequest } from "../detail-actions";
import { LeaderPhotoUpload } from "./leader-photo";
import { PausedActions } from "../lifecycle";
import { AddEmail, MemberLoginCell } from "../member-login-cell";
import { deleteGates, shownName } from "../records";
import { MoveMember } from "./move-member";
import { MemberRole } from "./member-role";
import { isChangeableRole, manageableRoles, ROLE_RANK, type Role } from "@/app/app/admin/new-account/tiers";
import { Button, buttonClasses } from "@/components/ui/button";
import { Section } from "./section";

export const metadata: Metadata = {
  title: "Voter",
  robots: { index: false, follow: false },
};

// Leader/admin view of one member (scoped by RLS). Hosts leader-side photo upload
// and the member's change-request review. A member has no business here.
export default async function MemberDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { profile: me } = await requireCaller();
  if (me.role === "member") notFound();

  // RLS scopes this: only an in-scope member is returned.
  const { data: member } = await supabase
    .from("members")
    .select("id, membership_number, full_name, date_of_birth, email, vin_id, gender, status, passport_photo_url, state_id, lga_id, ward_id, polling_unit_id, partner_id, user_id")
    .eq("id", id)
    .maybeSingle();
  if (!member) notFound();

  // Only the super admin can move a voter between partitions (they are the only
  // role that sees across them). Load the destinations for the picker.
  const canMove = me.role === "super_admin";
  const { data: activePartners } = canMove
    ? await supabase.from("partners").select("id, name, kind").eq("status", "active").order("name")
    : { data: null };

  const [st, lg, wd, pu, reqs] = await Promise.all([
    supabase.from("states").select("name").eq("id", member.state_id).maybeSingle(),
    supabase.from("lgas").select("name").eq("id", member.lga_id).maybeSingle(),
    supabase.from("wards").select("name").eq("id", member.ward_id).maybeSingle(),
    supabase.from("polling_units").select("name").eq("id", member.polling_unit_id).maybeSingle(),
    supabase
      .from("change_requests")
      .select("id, field, new_value, reason, status, created_at")
      .eq("member_id", member.id)
      .order("created_at", { ascending: false }),
  ]);
  const area = placeLine(pu.data?.name, wd.data?.name, lg.data?.name, st.data?.name);
  const name = shownName(member);
  const status = member.status as MemberStatus;
  const gate = status === "frozen" ? ((await deleteGates(supabase, [member.id])).get(member.id) ?? null) : null;
  const partner = await getCallerPartner();
  const noun = partner.state === "active" && partner.kind === "community" ? "member" : "voter";

  let photoUrl: string | null = null;
  if (member.passport_photo_url) {
    const admin = tryCreateAdminClient();
    const { data } = (await admin?.storage.from("member-photos").createSignedUrl(member.passport_photo_url, 600)) ?? { data: null };
    photoUrl = data?.signedUrl ?? null;
  }

  // Role (CR-0009 §3.3). RLS scopes the profile read the same way it scopes the
  // update, so a profile we cannot see is one we could not change either.
  const { data: login } = member.user_id
    ? await supabase.from("profiles").select("id, role").eq("id", member.user_id).maybeSingle()
    : { data: null };
  const roleOptions = manageableRoles(me.role as Role).filter(isChangeableRole);
  const currentRole = (login?.role ?? null) as Role | null;
  const canChangeRole =
    member.status === "active" &&
    currentRole !== null &&
    roleOptions.length > 0 &&
    ROLE_RANK[currentRole] > ROLE_RANK[me.role as Role];

  const canReview = isNationalTier(me.role) || isPartnerScoped(me.role) || me.role === "state_admin";
  const requests = reqs.data ?? [];
  const card =
    status === "active" ? (
      <a href={`/app/members/${member.id}/card`} className={buttonClasses({ variant: "secondary" })}>
        Download card
      </a>
    ) : null;
  const photo = (
    <span className="grid aspect-3/4 place-items-center overflow-hidden rounded-md bg-nav-active text-accent">
      {photoUrl ? (
        // A signed, short-lived link: not something the image optimiser can cache.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl} alt={`Photo of ${name}`} className="size-full object-cover" />
      ) : (
        <Icon name="profile" className="w-2/5" />
      )}
    </span>
  );
  const changePhoto = (className: string) =>
    status === "deleted" ? null : (
      <LeaderPhotoUpload memberId={member.id} name={name} currentUrl={photoUrl} className={className} />
    );

  return (
    <PageMain>
      <Link href="/app/members" className={buttonClasses({ variant: "secondary", size: "sm", className: "self-start" })}>
        <Icon name="chevron" className="size-4 rotate-90" />
        All {noun}s
      </Link>

      <div className="flex items-center gap-4">
        <div className="w-18 shrink-0 lg:hidden">{photo}</div>
        <div className="min-w-0 flex-1">
          <PageHeading
            title={
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {name}
                <StatusPill status={status} className="tracking-normal max-lg:hidden" />
              </span>
            }
            sub={<span className="font-mono">{member.membership_number}</span>}
            action={card}
          />
          <StatusPill status={status} className="mt-1 lg:hidden" />
        </div>
      </div>

      {status === "deleted" ? null : (
        <div className="flex gap-3 *:flex-1 lg:hidden">
          {card}
          {changePhoto("")}
        </div>
      )}

      <div className="flex items-start gap-12">
        <div className="flex w-50 shrink-0 flex-col gap-3 max-lg:hidden">
          {photo}
          {changePhoto("w-full")}
        </div>

        <div className="flex max-w-190 min-w-0 flex-1 flex-col gap-8">
          {status === "frozen" ? (
            <section className="flex flex-col gap-4 rounded-card bg-warning-soft p-4 lg:p-5">
              <div>
                <h2 className="text-lg font-semibold text-foreground">This membership is paused</h2>
                <p className="mt-1 text-sm text-foreground">
                  {name} paused it. They can start it again themselves, or you can do it for them.
                </p>
              </div>
              <PausedActions id={member.id} name={name} gate={gate} />
            </section>
          ) : null}

          <section aria-label="Details">
            <dl className="border-t border-border">
              <Fact label="Date of birth">{member.date_of_birth ? shortDate(member.date_of_birth) : none}</Fact>
              <Fact label="Gender">{member.gender ? <span className="capitalize">{member.gender}</span> : none}</Fact>
              <Fact label="Email">
                {member.email ??
                  // Staff can sign in with no email on their membership. Everyone
                  // else gets theirs on the line below, along with a login.
                  (member.user_id && status !== "deleted" ? (
                    <div className="flex items-center justify-between gap-2">
                      {none}
                      <AddEmail id={member.id} name={name} hasLogin />
                    </div>
                  ) : (
                    none
                  ))}
              </Fact>
              <Fact label="App login">
                <MemberLoginCell
                  id={member.id}
                  name={name}
                  hasLogin={!!member.user_id}
                  hasEmail={!!member.email}
                  removed={status === "deleted"}
                />
              </Fact>
              <Fact label="Voter's card number (VIN)">
                {member.vin_id ? <span className="font-mono">{member.vin_id}</span> : none}
              </Fact>
              <Fact label="Area">{area || none}</Fact>
            </dl>
          </section>

          {roleOptions.length > 0 && status !== "deleted" ? (
            <Section
              title="Role"
              text={
                currentRole
                  ? canChangeRole && currentRole === "member" && !member.vin_id
                    ? "Their role is Member. Add their voter's card number (VIN) before giving them a role."
                    : `Their role is ${roleLabel(currentRole)}.${
                        canChangeRole && currentRole === "member" ? " You can give them a role in your team." : ""
                      }`
                  : member.user_id
                    ? "Their account is outside your area, so you cannot see or change their role."
                    : "They have no app login yet, so they cannot be given a role."
              }
              action={
                canChangeRole && login && (currentRole !== "member" || member.vin_id) ? (
                  <MemberRole profileId={login.id} name={name} currentRole={currentRole!} options={roleOptions} />
                ) : null
              }
            />
          ) : null}

          {canMove && status !== "deleted" ? (
            <MoveMember
              memberId={member.id}
              name={name}
              currentPartnerId={member.partner_id}
              partners={activePartners ?? []}
            />
          ) : null}

          {/* A community partner has no requests page, but its members can still ask.
              This is the only place those can be decided. */}
          {noun === "member" && !reqs.error && requests.length === 0 ? null : (
            <section>
              <h2 className="text-lg font-semibold text-foreground">Correction requests</h2>
              {reqs.error ? (
                <p className="mt-3 border-t border-border-strong pt-4 text-base text-muted">
                  The requests could not be loaded. Reload the page to try again.
                </p>
              ) : requests.length === 0 ? (
                <p className="mt-3 border-t border-border-strong pt-4 text-base text-muted">
                  They have not asked for any corrections.
                </p>
              ) : (
                <ul className="mt-3 border-t border-border-strong">
                  {requests.map((r) => (
                    <li
                      key={r.id}
                      className="flex flex-col gap-3 border-b border-border py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 flex-1 items-start justify-between gap-4 sm:items-center">
                        <div className="min-w-0">
                          <p className="text-base font-semibold break-words text-foreground">
                            {fieldLabel(r.field)} to{" "}
                            {r.field === "date_of_birth" ? shortDate(r.new_value) : r.new_value}
                          </p>
                          {r.reason ? <p className="text-sm break-words text-foreground">“{r.reason}”</p> : null}
                          <p className="text-sm text-muted">Asked {shortDate(r.created_at)}</p>
                        </div>
                        <StatusPill status={r.status as MemberStatus} className="max-sm:mt-0.5" />
                      </div>
                      {canReview && r.status === "pending" ? (
                        <div className="flex gap-2 max-sm:*:flex-1">
                          <Decide id={r.id} decision="reject" label="Decline" />
                          <Decide id={r.id} decision="approve" label="Approve" />
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </PageMain>
  );
}

const none = <span className="font-normal text-muted">Not on record</span>;

/** One line: side by side on a computer, label above on a phone. */
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-border py-3 sm:flex sm:min-h-12 sm:items-center sm:gap-6">
      <dt className="text-sm text-muted sm:w-52 sm:shrink-0 sm:text-base">{label}</dt>
      <dd className="min-w-0 flex-1 text-base font-medium break-words text-foreground">{children}</dd>
    </div>
  );
}

function Decide({ id, decision, label }: { id: string; decision: "approve" | "reject"; label: string }) {
  return (
    <form action={reviewChangeRequest}>
      <input type="hidden" name="request_id" value={id} />
      <input type="hidden" name="decision" value={decision} />
      <Button type="submit" variant="secondary" size="sm" className="w-full">
        {label}
      </Button>
    </form>
  );
}
