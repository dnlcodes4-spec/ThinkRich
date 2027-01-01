import "server-only";
import type { CallerProfile } from "@/lib/auth/caller";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// "in Lagos", "in Oregun ward". A polling unit's name is a full address, too
// long for a headline.
export async function areaPhrase(supabase: Supabase, p: CallerProfile): Promise<string | null> {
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
  if (error) console.error(`[area] area name failed: ${error.code}`);
  return data ? `in ${data.name}${after}` : null;
}
