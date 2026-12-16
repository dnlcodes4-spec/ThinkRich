import "server-only";
import type { Database, Json } from "@/lib/database.types";
import { tryCreateAdminClient } from "@/lib/supabase/admin";
import type { ActivityAction } from "@/lib/activity-meta";

// Append an entry to the activity log. Writes use the service role (the table has
// no insert policy, so nothing holding a user JWT can forge an entry).
//
// Logging is deliberately BEST EFFORT: it never throws and never blocks the
// action that triggered it. Failing to record that a voter was registered must
// not stop the voter being registered.
//
// The action union + how each reads on the Activity page live in lib/activity-meta
// (one source of truth), so an emitter and the page can never drift.
export type { ActivityAction } from "@/lib/activity-meta";

export type ActivityEntry = {
  actorId: string | null;
  actorName: string;
  actorRole?: Database["public"]["Enums"]["user_role"] | null;
  action: ActivityAction;
  summary: string;
  subjectType?: string | null;
  subjectId?: string | null;
  stateId?: string | null;
  /** Partitions the log for partner organisations (migration 0046). */
  partnerId?: string | null;
  metadata?: Json | null;
};

/**
 * Log an action, resolving the actor's name and role from their id so callers
 * don't have to widen their own queries. Best effort, like `logActivity`.
 */
export async function logActivityAs(
  actorId: string | null,
  entry: Omit<ActivityEntry, "actorId" | "actorName" | "actorRole">,
): Promise<void> {
  try {
    const admin = tryCreateAdminClient();
    if (!admin) return;
    let actorName = "Unknown";
    let actorRole: Database["public"]["Enums"]["user_role"] | null = null;
    let actorPartnerId: string | null = null;
    if (actorId) {
      const { data } = await admin
        .from("profiles")
        .select("full_name, role, partner_id")
        .eq("id", actorId)
        .maybeSingle();
      actorName = data?.full_name ?? "Unknown";
      actorRole = data?.role ?? null;
      actorPartnerId = data?.partner_id ?? null;
    }
    // Explicit partnerId on the entry wins (the partner.onboarded|deactivated|
    // reactivated events pass the acted-on partner). Otherwise the row carries
    // the acting staff member's own partner_id, so partner activity stays in
    // that partner's partition and never leaks into the core log.
    await logActivity({
      ...entry,
      actorId,
      actorName,
      actorRole,
      partnerId: entry.partnerId ?? actorPartnerId,
    });
  } catch {
    // Never let logging break the operation it is recording.
  }
}

export async function logActivity(entry: ActivityEntry): Promise<void> {
  try {
    const admin = tryCreateAdminClient();
    if (!admin) return;
    await admin.from("activity_log").insert({
      actor_id: entry.actorId,
      actor_name: entry.actorName,
      actor_role: entry.actorRole ?? null,
      action: entry.action,
      summary: entry.summary,
      subject_type: entry.subjectType ?? null,
      subject_id: entry.subjectId ?? null,
      state_id: entry.stateId ?? null,
      partner_id: entry.partnerId ?? null,
      metadata: entry.metadata ?? null,
    });
  } catch {
    // Never let logging break the operation it is recording.
  }
}
