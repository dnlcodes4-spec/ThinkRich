import { timingSafeEqual } from "node:crypto";
import { drainErasures } from "@/lib/erasure";
import { serverEnv } from "@/lib/env.server";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";

// Daily retry of deleted members' photo and login removal (0070, lib/erasure.ts).
// Vercel Cron calls it with `Authorization: Bearer $CRON_SECRET`. With no secret
// configured it refuses every call, so it is never an open endpoint.

function authorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request): Promise<Response> {
  if (!authorized(request.headers.get("authorization"), serverEnv().CRON_SECRET)) {
    return new Response("Unauthorized", { status: 401 });
  }
  if (!isAdminConfigured()) return new Response("Service role not configured", { status: 503 });

  const admin = createAdminClient();

  // Drain the photo/login queue. Wrapped so a throw here can never skip the purge
  // below (the snapshot purge is a PII-retention control and must always run).
  let result = { done: 0, failed: 0, gaveUp: 0 };
  try {
    result = await drainErasures(admin, 100);
  } catch (e) {
    console.error("[erasure] drain threw", e instanceof Error ? e.message : String(e));
  }

  // Purge expired person-erasure recovery snapshots (CR-0032): a 30-day undo
  // window, after which the erasure is truly complete. Fail CLOSED: if the purge
  // errors, surface a 5xx so cron monitoring reports it rather than PII lingering.
  const { data: purged, error: purgeErr } = await admin.rpc("purge_expired_erasure_snapshots");
  if (purgeErr) {
    console.error(`[erasure] snapshot purge failed: ${purgeErr.code}`);
    return Response.json({ ...result, snapshotsPurged: 0, purgeError: purgeErr.code }, { status: 500 });
  }
  return Response.json({ ...result, snapshotsPurged: purged ?? 0 });
}
