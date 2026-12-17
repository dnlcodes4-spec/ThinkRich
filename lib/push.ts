import "server-only";
import webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env.server";

// Web Push delivery (T-010). Sends a minimal payload (title + link, no PII) to a
// user's stored subscriptions; the service worker (public/sw.js) shows it. Expired
// subscriptions (404/410) are pruned. Server-only: uses the VAPID private key.
let configured = false;
function ensureConfigured(): boolean {
  if (configured) return true;
  let pub: string | undefined;
  let priv: string | undefined;
  try {
    ({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv } = serverEnv());
  } catch (e) {
    // Push is optional: a malformed key must not take in-app notifications down
    // with it. The message names the variable, never its value.
    console.error("Web Push disabled:", e instanceof Error ? e.message : e);
    return false;
  }
  if (!pub || !priv) return false;
  webpush.setVapidDetails("mailto:hello@thinkrich.community", pub, priv);
  configured = true;
  return true;
}

export function pushConfigured(): boolean {
  return ensureConfigured();
}

export async function sendPushToUsers(
  userIds: string[],
  payload: { title: string; body?: string | null; link?: string | null },
): Promise<void> {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0 || !ensureConfigured()) return;

  const admin = createAdminClient();
  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("user_id", unique);
  if (!subs || subs.length === 0) return;

  const body = JSON.stringify({
    title: payload.title,
    body: payload.body ?? "",
    link: payload.link ?? "/app",
  });

  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body);
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("id", s.id);
      }
    }),
  );
}
