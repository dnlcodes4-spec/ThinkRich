import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCaller } from "@/lib/auth/caller";
import { getCallerPartner } from "@/lib/auth/partner";
import { isCoordinator, roleLabel } from "@/lib/terms";
import { manageableRoles, type Role } from "@/app/app/admin/new-account/tiers";
import {
  personQuery,
  placeLine,
  teamSearchOr,
  voterSearchOr,
  TEAM_RESULTS,
  VOTER_RESULTS,
  type PersonResults,
} from "@/lib/person-search";

// Find a person: what the header's search box asks as someone types.
//
// POST, so each keystroke stays out of URLs, history and access logs. It runs as
// the caller, so RLS decides who can be found: a State Coordinator only ever
// gets their state. The role check mirrors the shell, which offers the box to
// coordinators and above; it is not the control.

const bodySchema = z.object({ q: z.string().max(200) });
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const caller = await getCaller();
  if (caller.status === "signed_out") return reply({ error: "Sign in again to search." }, 401);
  if (caller.status !== "ok") return reply({ error: "Search is not working right now." }, 503);
  const { profile } = caller;
  if (!isCoordinator(profile.role)) return reply({ error: "Not permitted." }, 403);
  // A route handler bypasses the /app layout, so its suspension wall is repeated.
  const partner = await getCallerPartner();
  if (partner.state === "suspended" || partner.state === "unknown") {
    return reply({ error: "Not permitted." }, 403);
  }

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return reply({ error: "Type a name or a membership number." }, 400);
  const q = personQuery(body.data.q);
  const empty: PersonResults = { voters: [], team: [] };
  if (!q) return reply(empty);

  const supabase = await createClient();
  // A community partner has no team to manage, so it gets members only.
  const community = partner.state === "active" && partner.kind === "community";
  const roles = community ? [] : manageableRoles(profile.role as Role).filter((r) => r !== "member");

  const [voters, team] = await Promise.all([
    supabase
      .from("members")
      .select("id, full_name, membership_number, status, wards(name), lgas(name), states(name)")
      .or(voterSearchOr(q)!)
      .neq("status", "deleted")
      .order("full_name")
      .limit(VOTER_RESULTS),
    roles.length
      ? supabase
          .from("profiles")
          .select("id, full_name, role, lgas(name), states(name)")
          .in("role", roles)
          .or(teamSearchOr(q)!)
          .order("full_name")
          .limit(TEAM_RESULTS)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (voters.error || team.error) {
    console.error(`[find] search failed: ${voters.error?.code ?? team.error?.code}`);
    return reply({ error: "Search is not working right now." }, 503);
  }

  const results: PersonResults = {
    voters: voters.data.map((m) => ({
      id: m.id,
      name: m.full_name,
      number: m.membership_number,
      place: placeLine(m.wards?.name, m.lgas?.name, m.states?.name),
      status: m.status,
    })),
    team: (team.data ?? []).map((p) => ({
      id: p.id,
      name: p.full_name ?? "",
      detail: placeLine(roleLabel(p.role), p.lgas?.name, p.states?.name),
      href: `/app/admin/team?${new URLSearchParams({ level: p.role, q: p.full_name ?? "" })}`,
    })),
  };
  return reply(results);
}
