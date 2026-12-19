import { createClient } from "@/lib/supabase/server";
import { getCaller } from "@/lib/auth/caller";
import { buildMembershipCard, cardFileName } from "@/lib/membership-card";

// Membership card download (T-048, CR-0009 §3.5).
//
// A NEW DATA-EGRESS SURFACE, so authorization is the point of this file.
//
// It uses the CALLER's own client, never the service role, so `members_select`
// decides what may be fetched: a member sees only their own record, a leader only
// the members they registered, each admin only their own area. A request for
// someone else's card returns the same 404 as a card that does not exist, so the
// route cannot be used to probe which membership ids are real.
//
// Who is asking comes from the shared caller lookup. A route handler answers with
// a status rather than redirecting or throwing: 401 when signed out, 503 when the
// lookup itself failed (a fault, never a "not found"). The caller's profile plays
// no part in the decision, so a caller without one still falls through to RLS.

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  const caller = await getCaller();
  if (caller.status === "signed_out") return new Response("Sign in to download a card.", { status: 401 });
  if (caller.status === "error") {
    return new Response("We could not confirm your account just now. Please try again.", { status: 503 });
  }

  const supabase = await createClient();

  // RLS scopes this read. Seeing the row IS the authorization check.
  const { data: member } = await supabase
    .from("members")
    .select("membership_number, full_name, gender, status, state_id, lga_id, ward_id")
    .eq("id", id)
    .maybeSingle();

  if (!member) return new Response("Not found", { status: 404 });

  // A frozen or removed member must not be able to present a current card.
  if (member.status !== "active") {
    return new Response("This membership is not active.", { status: 403 });
  }

  const [{ data: state }, { data: lga }, { data: ward }] = await Promise.all([
    supabase.from("states").select("name").eq("id", member.state_id).maybeSingle(),
    supabase.from("lgas").select("name").eq("id", member.lga_id).maybeSingle(),
    supabase.from("wards").select("name").eq("id", member.ward_id).maybeSingle(),
  ]);

  const svg = await buildMembershipCard({
    fullName: member.full_name,
    gender: member.gender,
    stateName: state?.name ?? "",
    lgaName: lga?.name ?? "",
    // The ward's name, as the member chose it (CR-0027). wards.ward_number is a
    // system-assigned ordinal that contradicted names like "Ward 12 …".
    wardName: ward?.name ?? "",
    membershipNumber: member.membership_number,
  });

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="${cardFileName(member.membership_number)}"`,
      // Cards carry personal data and must never be held by a shared cache.
      "Cache-Control": "private, no-store",
    },
  });
}
