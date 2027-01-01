import { createClient } from "@/lib/supabase/server";
import type { GeoFilter } from "@/lib/admin-list";

export type GeoLevel = "state" | "lga" | "ward" | "polling_unit";
export type GeoChoice = { id: string; name: string };
const DEPTH: Record<GeoLevel, number> = { state: 0, lga: 1, ward: 2, polling_unit: 3 };

/**
 * The places someone may filter by, level by level. Null means the level is not
 * offered: it is fixed by their own area, its parent is not chosen yet, or the
 * list does not go that deep. Places are public reference data; this never
 * widens what anyone can see.
 */
export async function geoOptions(
  locked: GeoFilter,
  chosen: GeoFilter,
  maxDepth: GeoLevel = "polling_unit",
): Promise<Record<GeoLevel, GeoChoice[] | null>> {
  const supabase = await createClient();
  const reaches = (level: GeoLevel) => DEPTH[level] <= DEPTH[maxDepth];
  const stateId = locked.state_id ?? chosen.state_id;
  const lgaId = locked.lga_id ?? chosen.lga_id;
  const wardId = locked.ward_id ?? chosen.ward_id;
  const rows = (r: { data: GeoChoice[] | null }) => r.data ?? [];

  const [state, lga, ward, polling_unit] = await Promise.all([
    locked.state_id || !reaches("state")
      ? null
      : supabase.from("states").select("id, name").order("name").then(rows),
    !locked.lga_id && stateId && reaches("lga")
      ? supabase.from("lgas").select("id, name").eq("state_id", stateId).order("name").then(rows)
      : null,
    !locked.ward_id && lgaId && reaches("ward")
      ? supabase.from("wards").select("id, name").eq("lga_id", lgaId).order("name").then(rows)
      : null,
    !locked.polling_unit_id && wardId && reaches("polling_unit")
      ? supabase.from("polling_units").select("id, name").eq("ward_id", wardId).order("name").then(rows)
      : null,
  ]);
  return { state, lga, ward, polling_unit };
}
