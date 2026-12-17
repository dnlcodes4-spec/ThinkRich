import "server-only";
import { z } from "zod";

// Server-only environment (review F7 item 16). These secrets must never reach
// the client bundle, so they live in their own server-only module (the public
// ones are in lib/env.ts). Both are OPTIONAL: a deployment without the service
// role key or VAPID keys degrades as before (provisioning and push say they are
// not configured). What changes is that a value that IS set but malformed fails
// with a message naming the variable, instead of an opaque Auth error later.

// Empty strings count as unset (a blank line in .env).
const optional = <T extends z.ZodType>(s: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), s.optional());

const base64url = /^[A-Za-z0-9_-]+={0,2}$/;

export const serverEnvSchema = z
  .object({
    // A legacy JWT service_role key, or the newer sb_secret_ key.
    SUPABASE_SERVICE_ROLE_KEY: optional(
      z
        .string()
        .refine(
          (v) => v.startsWith("sb_secret_") || /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v),
          "must be a Supabase service_role JWT or an sb_secret_ key",
        ),
    ),
    // Raw P-256 VAPID keys, base64url: 32-byte private (43 chars), 65-byte public (87 chars).
    VAPID_PRIVATE_KEY: optional(z.string().regex(base64url, "must be base64url").length(43, "must be 43 characters")),
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: optional(
      z.string().regex(base64url, "must be base64url").length(87, "must be 87 characters"),
    ),
    // Vercel Cron sends it as a bearer token. Unset means the cron routes refuse every call.
    CRON_SECRET: optional(z.string().min(16, "must be at least 16 characters")),
  })
  .refine((e) => Boolean(e.VAPID_PRIVATE_KEY) === Boolean(e.NEXT_PUBLIC_VAPID_PUBLIC_KEY), {
    message: "set both VAPID keys or neither",
    path: ["VAPID_PRIVATE_KEY"],
  });

export type ServerEnv = z.infer<typeof serverEnvSchema>;

// Parsed on each use (cheap), not at import, so a page that never needs a
// secret is not taken down by one that is malformed.
export function serverEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    CRON_SECRET: process.env.CRON_SECRET,
  });
  if (!parsed.success) {
    // Names and rules only, never the values.
    const details = parsed.error.issues.map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`).join("\n");
    throw new Error(`Invalid server environment variables:\n${details}\nSee .env.example.`);
  }
  return parsed.data;
}
