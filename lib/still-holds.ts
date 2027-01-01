import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { counted } from "@/lib/home";

/**
 * Why someone cannot leave their post yet: voters are still registered under
 * them. Staff who filled in their own membership are their own registrar, so the
 * only "voter" left may be themselves, and that has to be said.
 *
 * `held` is what the blocked step counted: active voters for "role" (0028), every
 * record for the other two, removed voters included.
 *
 * It does not say "move them to another leader": nothing in the app can do that
 * yet (CR-0009 planned it). Say so here once it can.
 */
export async function stillHolds(
  supabase: SupabaseClient<Database>,
  id: string,
  name: string,
  held: number,
  blocked: "role" | "member" | "delete",
): Promise<string> {
  const so = {
    role: "so their role cannot change yet.",
    member: "so they cannot become a Member.",
    delete: "so their account cannot be deleted. Pausing it stops them signing in.",
  }[blocked];
  const { data } = await supabase.from("members").select("registered_by, status").eq("user_id", id).maybeSingle();
  const self = data?.registered_by === id && (blocked !== "role" || data.status === "active");
  const others = self ? held - 1 : held;
  if (others <= 0) return `${name}'s own membership is registered under them, ${so}`;
  if (blocked === "role") return `${name} still has ${counted(others, "active voter", "active voters")}, ${so}`;
  return `${counted(others, "voter is", "voters are")} registered under ${name}, counting any removed ones, ${so}`;
}
