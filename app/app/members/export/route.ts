import { createClient } from "@/lib/supabase/server";
import { requireCaller } from "@/lib/auth/caller";
import { logActivityAs } from "@/lib/activity";
import { parseMemberListFilters, applyMemberListFilters } from "@/lib/members-filter";
import type { GeoFilter } from "@/lib/admin-list";
import { toCsv } from "@/lib/csv";

// CSV export of the Registered-voters roster (CR-0029). Runs under the caller's
// own RLS-scoped client, so it can only ever export rows the roster already shows,
// and it reuses the roster's exact filters (members-filter) so "export" means
// "export the current filtered view". The export records an activity entry (who +
// how many + which filter kinds, never the PII itself).
//
// Columns EXCLUDE the government identifiers NIN and VIN: those are higher
// sensitivity than an operational contact list, and the export column policy for
// them is a client decision (see CR-0029 §3/§4). Email and phone are included as
// the point of an operational roster; revisit with the client if that changes.

const EXPORT_MAX = 100_000; // guard against a runaway export

type ExportRow = {
  full_name: string;
  membership_number: string;
  status: string;
  created_at: string;
  email: string | null;
  phone: string | null;
  states: { name: string } | null;
  lgas: { name: string } | null;
  wards: { name: string } | null;
  polling_units: { name: string } | null;
};

export async function GET(request: Request) {
  const { profile } = await requireCaller();
  // Members have no roster; everyone else exports within their RLS scope.
  if (profile.role === "member") {
    return new Response("Not permitted.", { status: 403 });
  }

  const supabase = await createClient();

  // Fail closed on a suspended partner, matching the /app layout's suspension
  // wall (a route handler bypasses that layout, so the check must be repeated).
  if (profile.partner_id) {
    const { data: partner, error: partnerErr } = await supabase
      .from("partners")
      .select("status")
      .eq("id", profile.partner_id)
      .maybeSingle();
    if (partnerErr || partner?.status !== "active") {
      return new Response("Your organisation is suspended.", { status: 403 });
    }
  }

  const url = new URL(request.url);
  const sp = Object.fromEntries(url.searchParams.entries());

  const locked: GeoFilter = {
    state_id: profile.state_id ?? undefined,
    lga_id: profile.lga_id ?? undefined,
    ward_id: profile.ward_id ?? undefined,
    polling_unit_id: profile.polling_unit_id ?? undefined,
  };
  const filters = parseMemberListFilters(sp, locked);

  const { data, error } = await applyMemberListFilters(
    supabase
      .from("members")
      .select(
        "full_name, membership_number, status, created_at, email, phone, states(name), lgas(name), wards(name), polling_units(name)",
      ),
    filters,
  )
    // Never export anonymised tombstones: their name is "(deleted)" and email is
    // nulled, but a bulk export must not surface any residual PII (e.g. a phone
    // that older anonymisation left behind). A status=deleted filter yields none.
    .neq("status", "deleted")
    .order("membership_number", { ascending: true })
    .limit(EXPORT_MAX);

  if (error) {
    return new Response("Could not generate the export. Please try again.", { status: 500 });
  }

  const rows = (data ?? []) as unknown as ExportRow[];
  const header = [
    "Name",
    "Membership number",
    "Status",
    "Registered",
    "Email",
    "Phone",
    "State",
    "LGA",
    "Ward",
    "Polling unit",
  ];
  const csv = toCsv(
    header,
    rows.map((r) => [
      r.full_name,
      r.membership_number,
      r.status,
      r.created_at ? r.created_at.slice(0, 10) : "",
      r.email,
      r.phone,
      r.states?.name ?? "",
      r.lgas?.name ?? "",
      r.wards?.name ?? "",
      r.polling_units?.name ?? "",
    ]),
  );

  // Record the export without the row contents or the raw search term (a search
  // term can itself be a person's name). Only the kinds of filter are noted.
  const kinds: string[] = [];
  if (filters.q) kinds.push("search");
  if (filters.geo.state_id || filters.geo.lga_id || filters.geo.ward_id || filters.geo.polling_unit_id) kinds.push("area");
  if (filters.status) kinds.push("status");
  if (filters.noEmailOnly) kinds.push("no-email");
  if (filters.noLoginOnly) kinds.push("no-login");
  await logActivityAs(profile.id, {
    action: "roster.exported",
    summary: `Exported ${rows.length} voter${rows.length === 1 ? "" : "s"} to CSV${kinds.length ? ` (filtered by ${kinds.join(", ")})` : ""}`,
    subjectType: "roster",
    subjectId: null,
    stateId: profile.state_id ?? null,
  });

  const date = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="voters-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
