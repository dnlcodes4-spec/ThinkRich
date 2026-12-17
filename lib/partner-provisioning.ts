import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { VIN_INVALID } from "@/lib/vin";
import { normalizePhone, PHONE_INVALID } from "@/lib/phone";
import { claimVin, createAccount } from "@/lib/accounts";

type Admin = SupabaseClient<Database>;

// Callers that create other rows first (onboarding creates the partner) use this
// to bail before doing so; provisionPartnerAdmin also re-checks as defense.
export { vinAlreadyRegistered } from "@/lib/accounts";

export type ProvisionPartnerAdminResult =
  | { ok: true; userId: string; tempPassword: string; email: string }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };

// Create one `partner_admin` account for an existing partner: validate + dedupe
// the VIN, create the auth user with a temp password, insert the profile (no
// geography — `profiles_scope_matches_role` requires that for the role), and
// unwind the auth user if the profile write fails. It does NOT touch the
// `partners` row; onboarding owns that and its own rollback.
//
// Uses the service-role `admin` client throughout: creating an auth user needs
// it, and the caller has already checked the actor is a super admin.
export async function provisionPartnerAdmin(
  admin: Admin,
  input: {
    partnerId: string;
    fullName: string;
    email: string;
    vin: string;
    phone: string;
  },
): Promise<ProvisionPartnerAdminResult> {
  const phone = normalizePhone(input.phone);
  if (!phone) return { ok: false, message: PHONE_INVALID, fieldErrors: { adminPhone: PHONE_INVALID } };

  // Refuse a card that already belongs to someone before creating anything.
  const claimed = await claimVin(admin, input.vin);
  if (!claimed.ok) {
    return claimed.reason === "taken"
      ? { ok: false, message: "That voter's card number is already registered.", fieldErrors: { adminVin: "Already registered." } }
      : { ok: false, message: VIN_INVALID, fieldErrors: { adminVin: VIN_INVALID } };
  }

  const account = await createAccount(admin, {
    email: input.email,
    profile: {
      role: "partner_admin",
      full_name: input.fullName,
      partner_id: input.partnerId,
      vin_id: claimed.vin,
      phone,
      status: "active",
    },
  });
  if (!account.ok) {
    if (account.reason === "email_taken") {
      return { ok: false, message: "An account with that email already exists.", fieldErrors: { adminEmail: "Already in use." } };
    }
    return {
      ok: false,
      message:
        account.reason === "profile_failed"
          ? "Could not save the admin's profile. Please try again."
          : "Could not create the admin account. Please try again.",
    };
  }

  return { ok: true, userId: account.userId, tempPassword: account.tempPassword, email: input.email };
}
