import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireCaller } from "@/lib/auth/caller";
import { tryCreateAdminClient } from "@/lib/supabase/admin";
import { StatusPill, type MemberStatus } from "@/components/ui/status-pill";
import { isNationalTier, isPartnerScoped } from "@/lib/terms";
import { fieldLabel } from "../change-request-fields";
import { reviewChangeRequest } from "../detail-actions";
import { LeaderPhotoUpload } from "./leader-photo";
import { AddMemberEmail } from "./add-email";
import { MoveMember } from "./move-member";
import { MemberRole } from "./member-role";
import { isChangeableRole, manageableRoles, ROLE_RANK, type Role } from "@/app/app/admin/new-account/tiers";
import { roleLabel } from "@/lib/terms";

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
  const geography = [st.data?.name, lg.data?.name, wd.data?.name, pu.data?.name].filter(Boolean).join(" › ");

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
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-NG", { year: "numeric", month: "short", day: "numeric" });

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <Link href="/app/members" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
        ← All members
      </Link>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">{member.full_name}</h1>
          <p className="mt-1 font-mono text-sm text-muted">{member.membership_number}</p>
        </div>
        <div className="flex items-center gap-3">
          {member.status === "active" ? (
            <a
              href={`/app/members/${member.id}/card`}
              className="inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-4 text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted"
            >
              Download card
            </a>
          ) : null}
          <StatusPill status={member.status as MemberStatus} />
        </div>
      </div>

      <div className="mt-10 grid gap-10 sm:grid-cols-[10rem_1fr]">
        <div>
          <h2 className="mb-3 text-sm font-semibold text-foreground">Passport photo</h2>
          <LeaderPhotoUpload memberId={member.id} currentUrl={photoUrl} />
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold text-foreground">Details</h2>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
            <Fact label="Date of birth" value={member.date_of_birth ? fmtDate(member.date_of_birth) : "Not provided"} />
            {member.email ? (
              <Fact label="Email" value={member.email} />
            ) : (
              <div>
                <dt className="text-muted">Email</dt>
                {member.status === "deleted" ? (
                  <dd className="mt-0.5 font-medium text-foreground">Not provided</dd>
                ) : (
                  <dd className="mt-0.5">
                    <AddMemberEmail memberId={member.id} />
                  </dd>
                )}
              </div>
            )}
            <Fact label="Voter's ID (VIN)" value={member.vin_id ?? "Not provided"} />
            <Fact label="Gender" value={member.gender ?? "Not provided"} />
            <div className="sm:col-span-2">
              <Fact label="Area" value={geography || "Not set"} />
            </div>
          </dl>
        </div>
      </div>

      {roleOptions.length > 0 ? (
        <section className="mt-12 border-t border-border pt-8">
          <h2 className="text-sm font-semibold text-foreground">Role</h2>
          <p className="mt-3 text-sm text-foreground">
            {currentRole ? (
              <>
                Holds the role of <span className="font-semibold">{roleLabel(currentRole)}</span>.
              </>
            ) : member.user_id ? (
              "Their account is outside your area, so you cannot see or change their role."
            ) : (
              "This voter has no sign-in account yet, so they cannot be given a role."
            )}
          </p>
          {canChangeRole && currentRole === "member" && !member.vin_id ? (
            <p className="mt-2 text-sm text-muted">
              Add their voter&apos;s card number (VIN) before promoting them: every role above Member
              must carry one.
            </p>
          ) : canChangeRole && login ? (
            <MemberRole
              profileId={login.id}
              name={member.full_name}
              currentRole={currentRole!}
              options={roleOptions}
            />
          ) : null}
        </section>
      ) : null}

      <section className="mt-12 border-t border-border pt-8">
        <h2 className="text-sm font-semibold text-foreground">
          Correction requests <span className="text-muted">({requests.length})</span>
        </h2>
        {requests.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No correction requests.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {requests.map((r) => (
              <li key={r.id} className="rounded-card border border-border bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{fieldLabel(r.field)}</p>
                    <p className="mt-0.5 text-sm text-foreground">
                      New value: <span className="font-medium">{r.new_value}</span>
                    </p>
                    {r.reason ? <p className="mt-1 text-xs text-muted">Reason: {r.reason}</p> : null}
                    <p className="mt-1 text-xs text-muted">{fmtDate(r.created_at)}</p>
                  </div>
                  <RequestStatus status={r.status} />
                </div>
                {canReview && r.status === "pending" ? (
                  <div className="mt-3 flex gap-2">
                    <form action={reviewChangeRequest}>
                      <input type="hidden" name="request_id" value={r.id} />
                      <input type="hidden" name="decision" value="approve" />
                      <button className="min-h-9 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary-hover">
                        Approve &amp; apply
                      </button>
                    </form>
                    <form action={reviewChangeRequest}>
                      <input type="hidden" name="request_id" value={r.id} />
                      <input type="hidden" name="decision" value="reject" />
                      <button className="min-h-9 rounded-md border border-danger/50 px-3 text-xs font-semibold text-danger hover:bg-danger-soft">
                        Decline
                      </button>
                    </form>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {canMove ? (
        <MoveMember
          memberId={member.id}
          currentPartnerId={member.partner_id}
          partners={activePartners ?? []}
        />
      ) : null}
    </main>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium break-all text-foreground">{value}</dd>
    </div>
  );
}

function RequestStatus({ status }: { status: string }) {
  const map: Record<string, { label: string; className: string }> = {
    pending: { label: "Waiting for review", className: "text-warning bg-warning-soft border-warning/30" },
    approved: { label: "Applied", className: "text-success bg-success-soft border-success/30" },
    rejected: { label: "Declined", className: "text-danger bg-danger-soft border-danger/30" },
  };
  const s = map[status] ?? { label: status, className: "" };
  return (
    <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold ${s.className}`}>
      {s.label}
    </span>
  );
}
