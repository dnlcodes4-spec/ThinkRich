import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

export type Supabase = Awaited<ReturnType<typeof createClient>>;

export type OwnMember = {
  id: string;
  membership_number: string;
  full_name: string;
  status: Database["public"]["Enums"]["member_status"];
  state_id: string | null;
  lga_id: string | null;
  ward_id: string | null;
  states: { name: string } | null;
  lgas: { name: string } | null;
  wards: { name: string } | null;
};

/** No membership yet and a failed read are different things to tell someone. */
export type OwnMembership = { member: OwnMember | null; failed: boolean };

/** The caller's own membership. Every account should hold one (CR-0014). */
export async function fetchOwnMember(supabase: Supabase, userId: string): Promise<OwnMembership> {
  const { data, error } = await supabase
    .from("members")
    .select(
      "id, membership_number, full_name, status, state_id, lga_id, ward_id, states(name), lgas(name), wards(name)",
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (error) console.error(`[home] own member read failed: ${error.code}`);
  return { member: data as OwnMember | null, failed: !!error };
}

/**
 * A count, or null when it could not be read. Null is never shown as 0: a
 * failed read must not tell someone they have no voters.
 */
export async function countOf(
  what: string,
  query: PromiseLike<{ count: number | null; error: { code: string } | null }>,
): Promise<number | null> {
  const { count, error } = await query;
  if (error) {
    console.error(`[home] ${what} count failed: ${error.code}`);
    return null;
  }
  return count ?? 0;
}
