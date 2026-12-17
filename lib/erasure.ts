import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

// Finishes deleting removed members outside Postgres: their passport photo in
// Storage and their Auth login. delete_member() queues both in the same
// transaction as the erasure (0070); this drains the queue. Run right after a
// deletion and once a day by the cron route, so a failed call is retried with a
// growing wait instead of being forgotten. Needs the service role (ADR-0020:
// Storage and the Auth admin API).

export const PHOTO_BUCKET = "member-photos";
const GIVE_UP_AFTER = 8; // matches erasures_due() in 0070

export type DrainResult = { done: number; failed: number; gaveUp: number };

export async function drainErasures(admin: SupabaseClient<Database>, limit = 20): Promise<DrainResult> {
  const result: DrainResult = { done: 0, failed: 0, gaveUp: 0 };
  const { data: due, error } = await admin.rpc("erasures_due", { p_limit: limit });
  if (error) {
    console.error(`[erasure] could not read the queue: ${error.code}`);
    return result;
  }

  for (const item of due ?? []) {
    const failure = await erase(admin, item.kind, item.ref);
    const { data: attempts, error: settleErr } = await admin.rpc(
      "erasure_result",
      failure ? { p_id: item.id, p_error: failure } : { p_id: item.id },
    );
    if (settleErr) {
      console.error(`[erasure] could not record the result for item ${item.id}: ${settleErr.code}`);
      continue;
    }
    if (!failure) {
      result.done += 1;
      continue;
    }
    result.failed += 1;
    if ((attempts ?? 0) >= GIVE_UP_AFTER) {
      result.gaveUp += 1;
      // Ids only, never personal data: enough for an operator to finish by hand.
      console.error("[erasure] giving up; remove by hand", {
        item: item.id,
        member: item.member_id,
        kind: item.kind,
        ref: item.ref,
        error: failure,
      });
    }
  }
  return result;
}

/** Remove one thing; null on success, else the error message. Idempotent. */
async function erase(admin: SupabaseClient<Database>, kind: string, ref: string): Promise<string | null> {
  if (kind === "photo") {
    // Removing a file that is already gone is not an error.
    const { error } = await admin.storage.from(PHOTO_BUCKET).remove([ref]);
    return error ? error.message : null;
  }
  if (kind === "auth_user") {
    const { error } = await admin.auth.admin.deleteUser(ref);
    // Already deleted counts as done.
    if (!error || error.status === 404 || error.code === "user_not_found") return null;
    return error.message;
  }
  return `unknown kind ${kind}`;
}
