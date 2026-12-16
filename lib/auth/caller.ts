import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

// Who is calling, and their profile: looked up once per request, in one place.
//
// Before this, every page and action re-ran getUser() and its own profiles read,
// and every copy treated a FAILED read the same as a missing row. The failure then
// became a role: the home page showed the member dashboard (`role ?? "member"`)
// and new-account said "Your role cannot create accounts". Reproduced in
// production on 2026-12-16, right after a sign-in. RLS was never involved: the
// profiles policy always lets a user read their own row, so an empty result for a
// signed-in user can only be an error.
//
// The rule this module exists for: an error is never a role. It is retried,
// logged with its code, and otherwise surfaced as `status: "error"`.
//
// Why retry at all: the Supabase API logs show the failing read is PostgREST
// rejecting a token 1-2 seconds old with PGRST303 (JWT time claims), only right
// after a sign-in or token refresh. Nine such rejections in the 24h to
// 2026-12-16 09:00Z, every one a token 1-2s old. A moment later the same token
// is accepted, so ATTEMPTS and the growing delay are sized to outlast that window.

export type CallerProfile = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  | "id"
  | "role"
  | "full_name"
  | "state_id"
  | "lga_id"
  | "ward_id"
  | "polling_unit_id"
  | "partner_id"
  | "vin_id"
  | "status"
>;

const PROFILE_COLUMNS =
  "id, role, full_name, state_id, lga_id, ward_id, polling_unit_id, partner_id, vin_id, status";

export type Caller =
  | { status: "ok"; user: User; profile: CallerProfile }
  | { status: "no_profile"; user: User }
  | { status: "signed_out" }
  | { status: "error"; stage: "auth" | "profile"; code: string };

type AuthErrorLike = { name?: string; status?: number; message?: string } | null;
type DbErrorLike = { code?: string; message?: string } | null;

// Auth answered, and the answer is "no valid session": that is signed out, not a fault.
function isNoSession(error: AuthErrorLike): boolean {
  if (!error) return true;
  return error.name === "AuthSessionMissingError" || error.status === 401 || error.status === 403;
}

// Logged with the error code only: messages can echo request data (an email, a
// row), so they never reach the log.
function logFailure(stage: "auth" | "profile", attempt: number, code: string) {
  console.error(`[caller] ${stage} lookup failed (attempt ${attempt}): ${code}`);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Waits of retryDelayMs, then 2 x retryDelayMs: 1.5s in total at the default,
// which covers the 1-2s rejection window observed in production.
const ATTEMPTS = 3;

/** Uncached lookup. Use `getCaller()` in app code; this is exported for tests. */
export async function lookupCaller({ retryDelayMs = 500 }: { retryDelayMs?: number } = {}): Promise<Caller> {
  const supabase = await createClient();

  let user: User | null = null;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const { data, error } = await supabase.auth.getUser();
    if (data.user) {
      user = data.user;
      break;
    }
    if (isNoSession(error as AuthErrorLike)) return { status: "signed_out" };
    const code = (error as AuthErrorLike)?.name ?? "unknown";
    logFailure("auth", attempt, code);
    if (attempt === ATTEMPTS) return { status: "error", stage: "auth", code };
    await sleep(retryDelayMs * attempt);
  }
  if (!user) return { status: "signed_out" };

  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const { data, error } = await supabase
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("id", user.id)
      .maybeSingle();
    if (!error) {
      return data ? { status: "ok", user, profile: data as CallerProfile } : { status: "no_profile", user };
    }
    const code = (error as DbErrorLike)?.code ?? "unknown";
    logFailure("profile", attempt, code);
    if (attempt === ATTEMPTS) return { status: "error", stage: "profile", code };
    await sleep(retryDelayMs * attempt);
  }
  return { status: "error", stage: "profile", code: "unreachable" };
}

/**
 * The caller for this request. `cache` makes the layout and the page share one
 * lookup instead of each running their own (and failing independently).
 */
export const getCaller = cache(() => lookupCaller());

/** Thrown by pages when the caller cannot be determined, so the error boundary
 * (with a real retry) shows instead of a page rendered for the wrong role. */
export class CallerLookupError extends Error {
  constructor(stage: "auth" | "profile", code: string) {
    super(`Caller lookup failed at ${stage} (${code})`);
    this.name = "CallerLookupError";
  }
}

/**
 * For Server Component pages. Signed out goes to /login; a lookup error or a
 * missing profile throws CallerLookupError into the route's error boundary.
 * It never returns a guessed role.
 */
export async function requireCaller(): Promise<{ user: User; profile: CallerProfile }> {
  const caller = await getCaller();
  if (caller.status === "signed_out") redirect("/login");
  if (caller.status === "error") throw new CallerLookupError(caller.stage, caller.code);
  if (caller.status === "no_profile") throw new CallerLookupError("profile", "no_profile");
  return { user: caller.user, profile: caller.profile };
}

export const SIGNED_OUT_MESSAGE = "You must be signed in.";
export const LOOKUP_FAILED_MESSAGE = "We could not confirm your account just now. Please try again.";
export const NO_PROFILE_MESSAGE = "Your profile was not found.";

/**
 * For Server Actions, which must answer the form rather than throw. Returns the
 * caller, or a message to show. A failed lookup is reported as a failure, never
 * as "your role cannot do that".
 */
export async function callerForAction(): Promise<
  { ok: true; user: User; profile: CallerProfile } | { ok: false; message: string }
> {
  const caller = await getCaller();
  if (caller.status === "signed_out") return { ok: false, message: SIGNED_OUT_MESSAGE };
  if (caller.status === "error") return { ok: false, message: LOOKUP_FAILED_MESSAGE };
  if (caller.status === "no_profile") return { ok: false, message: NO_PROFILE_MESSAGE };
  return { ok: true, user: caller.user, profile: caller.profile };
}
