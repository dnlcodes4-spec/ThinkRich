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
  const result = await drainErasures(admin, 100);
  // Purge expired person-erasure recovery snapshots (CR-0032): the snapshot is a
  // 30-day undo window, after which the erasure is truly complete.
  const { data: purged } = await admin.rpc("purge_expired_erasure_snapshots");
  return Response.json({ ...result, snapshotsPurged: purged ?? 0 });
}
