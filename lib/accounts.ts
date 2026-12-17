import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { generateTempPassword } from "@/lib/provisioning";
import { FLAG_TEMPORARY } from "@/lib/must-change-password";
import { normalizeVin } from "@/lib/vin";

// The one way an account is created (review F7 item 1). Before, the same steps
// were written out four times (new-account, partner onboarding, provision-login,
// the dev national-admin bootstrap) and had already drifted: only some set
// partner_id (F6), and one did not flag its temporary password.
//
// Both helpers take the service-role client: creating an Auth user needs it,
// and every caller has already authorized the actor. Each caller maps the
// `reason` to its own field names and wording.

type Admin = SupabaseClient<Database>;
type ProfileInsert = Database["public"]["Tables"]["profiles"]["Insert"];

export type ClaimVinResult =
  | { ok: true; vin: string }
  | { ok: false; reason: "invalid" | "taken" | "save_failed" };

// Normalise the voter's card number, refuse one that already belongs to a member
// or a profile, and make sure its voter_ids row exists (a profile references it).
// The unique indexes stay the real guarantee; this gives a clear error before an
// Auth user is created and then thrown away.
export async function claimVin(admin: Admin, raw: string | null | undefined): Promise<ClaimVinResult> {
  const vin = normalizeVin(raw ?? null);
  if (!vin) return { ok: false, reason: "invalid" };
  if (await vinAlreadyRegistered(admin, vin)) return { ok: false, reason: "taken" };
  const { error } = await admin.from("voter_ids").upsert({ vin }, { onConflict: "vin" });
  if (error) return { ok: false, reason: "save_failed" };
  return { ok: true, vin };
}

// True when this VIN already belongs to a member or a profile.
export async function vinAlreadyRegistered(admin: Admin, vin: string): Promise<boolean> {
  const [{ data: onMember }, { data: onProfile }] = await Promise.all([
    admin.from("members").select("id").eq("vin_id", vin).maybeSingle(),
    admin.from("profiles").select("id").eq("vin_id", vin).maybeSingle(),
  ]);
  return Boolean(onMember || onProfile);
}

// Everything a profile needs except its id, which is the new Auth user's.
// partner_id is REQUIRED (null for the core movement) so no caller can forget
// the partition again: leaving it out is a type error, not a silent core row.
export type NewProfile = Omit<ProfileInsert, "id" | "partner_id"> & {
  partner_id: string | null;
};

export type CreateAccountResult =
  | { ok: true; userId: string; tempPassword: string }
  | {
      ok: false;
      reason: "email_taken" | "auth_failed" | "profile_failed";
      // The profile insert's error, for callers that recognise a specific one
      // (an inactive partner, see lib/partner-suspended.ts).
      error?: { code?: string; message?: string };
    };

// Create the Auth user with a temporary password (the user must change it at
// first sign-in), then the profile. If the profile insert fails, the Auth user
// is deleted so no orphan login is left behind.
export async function createAccount(
  admin: Admin,
  input: { email: string; profile: NewProfile },
): Promise<CreateAccountResult> {
  const tempPassword = generateTempPassword();
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: input.email,
    password: tempPassword,
    email_confirm: true,
    app_metadata: FLAG_TEMPORARY,
  });
  if (createErr || !created?.user) {
    const m = (createErr?.message ?? "").toLowerCase();
    const taken = m.includes("already") || m.includes("registered") || m.includes("exists");
    return { ok: false, reason: taken ? "email_taken" : "auth_failed" };
  }

  const { error: profileErr } = await admin.from("profiles").insert({ ...input.profile, id: created.user.id });
  if (profileErr) {
    await admin.auth.admin.deleteUser(created.user.id); // no orphan auth user
    return { ok: false, reason: "profile_failed", error: { code: profileErr.code, message: profileErr.message } };
  }
  return { ok: true, userId: created.user.id, tempPassword };
}

// Give an existing login a new temporary password, which must be changed at the
// next sign-in. Returns the password to show once, or null when Auth refused.
export async function resetToTemporaryPassword(admin: Admin, userId: string): Promise<string | null> {
  const tempPassword = generateTempPassword();
  const { error } = await admin.auth.admin.updateUserById(userId, {
    password: tempPassword,
    app_metadata: FLAG_TEMPORARY,
  });
  return error ? null : tempPassword;
}
