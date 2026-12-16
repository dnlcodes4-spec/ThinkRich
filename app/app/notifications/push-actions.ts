"use server";

import { z } from "zod";
import { getCaller } from "@/lib/auth/caller";
import { createAdminClient } from "@/lib/supabase/admin";

const subSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});

// Store this device's push subscription for the signed-in user (upsert by
// user + endpoint). Writes via the service role; the row is always the caller's.
export async function subscribeUser(sub: unknown): Promise<{ ok: boolean }> {
  // Only the session is needed; the row is keyed to the caller's own id.
  const caller = await getCaller();
  if (caller.status === "signed_out" || caller.status === "error") return { ok: false };
  const { user } = caller;

  const parsed = subSchema.safeParse(sub);
  if (!parsed.success) return { ok: false };

  const admin = createAdminClient();
  const { error } = await admin.from("push_subscriptions").upsert(
    {
      user_id: user.id,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
    },
    { onConflict: "user_id,endpoint" },
  );
  return { ok: !error };
}

export async function unsubscribeUser(endpoint: string): Promise<{ ok: boolean }> {
  // Only the session is needed; the row is keyed to the caller's own id.
  const caller = await getCaller();
  if (caller.status === "signed_out" || caller.status === "error") return { ok: false };
  const { user } = caller;
  if (typeof endpoint !== "string" || !endpoint) return { ok: false };

  const admin = createAdminClient();
  await admin.from("push_subscriptions").delete().eq("user_id", user.id).eq("endpoint", endpoint);
  return { ok: true };
}
