import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { DeleteGate } from "./lifecycle";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Erasing someone leaves "(deleted)" where the name was. Say it in plain words. */
export function shownName(m: { full_name: string; status: string }): string {
  return m.status === "deleted" && m.full_name === "(deleted)" ? "Removed voter" : m.full_name;
}

/** When each paused membership may be deleted. The database checks it again. */
export async function deleteGates(supabase: Supabase, memberIds: string[]): Promise<Map<string, DeleteGate>> {
  if (memberIds.length === 0) return new Map();
  const { data, error } = await supabase
    .from("opt_out_requests")
    .select("member_id, retention_until")
    .eq("status", "frozen")
    .in("member_id", memberIds);
  if (error) console.error(`[members] retention dates failed: ${error.code}`);
  const now = Date.now();
  return new Map(
    (data ?? []).map((r) => [r.member_id, { from: r.retention_until, due: Date.parse(r.retention_until) <= now }]),
  );
}
