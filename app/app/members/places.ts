"use server";

import { z } from "zod";
import { PLACE, type PlaceLevel } from "@/app/app/admin/new-account/tiers";
import { callerForAction } from "@/lib/auth/caller";
import { sortWards } from "@/lib/geo/ward-order";
import { createClient } from "@/lib/supabase/server";

export type Place = { id: string; name: string };

const input = z.object({
  level: z.enum(["state", "lga", "ward", "polling_unit"]),
  inside: z.string().uuid().nullable(),
});

/** The places at one level inside the one above it. Null when they could not be
 *  read. Place names are public reference data, so this shows nobody's details. */
export async function placesIn(level: PlaceLevel, inside: string | null): Promise<Place[] | null> {
  const parsed = input.safeParse({ level, inside });
  const caller = await callerForAction();
  if (!parsed.success || !caller.ok) return null;
  const { table, above } = PLACE[parsed.data.level];
  if (above && !parsed.data.inside) return null;

  const supabase = await createClient();
  let query = supabase.from(table).select("id, name").order("name");
  if (above) query = query.eq(above as never, parsed.data.inside as never);
  const { data, error } = await query;
  if (error) {
    console.error(`[places] ${table} failed: ${error.code}`);
    return null;
  }
  return parsed.data.level === "ward" ? sortWards(data) : data;
}
