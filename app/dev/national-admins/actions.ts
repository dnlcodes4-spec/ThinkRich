"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fullNameField } from "@/lib/full-name";
import { zodFail } from "@/lib/action-state";
import { emailField } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import { claimVin, createAccount } from "@/lib/accounts";
import { VIN_INVALID } from "@/lib/vin";

// DEV-ONLY bootstrap (ADR-0012). There is no national admin above a national admin,
// so the chain has to start somewhere. This page/actions create that first account
// with the service role (which bypasses RLS) and NO authenticated caller — which is
// exactly why they must not exist in production. Each action re-checks the env
// itself, because a Server Action is invokable without the page ever rendering.
function devOnly(): { blocked: true } | null {
  return process.env.NODE_ENV === "production" ? { blocked: true } : null;
}

const PATH = "/dev/national-admins";

export type BootstrapState = {
  status: "idle" | "success" | "error";
  message?: string;
  tempPassword?: string;
  email?: string;
  fieldErrors?: Record<string, string>;
};

const schema = z.object({
  full_name: fullNameField("Enter the person's full name."),
  email: emailField(),
  // CR-0009: every active non-member profile must carry a VIN (profiles_vin_required).
  // The bootstrap creates a national admin, so it needs one too.
  vin: z.string().trim().min(1, "Enter the voter's card number (VIN)."),
});

export async function createNationalAdmin(
  _prev: BootstrapState,
  formData: FormData,
): Promise<BootstrapState> {
  if (devOnly()) return { status: "error", message: "Not available." };

  const parsed = schema.safeParse({
    full_name: formData.get("full_name"),
    email: formData.get("email"),
    vin: formData.get("vin"),
  });
  if (!parsed.success) {
    return zodFail(parsed.error);
  }

  const admin = createAdminClient();

  // Normalise, dedupe and save the card, then create the login and profile
  // (lib/accounts.ts). The temporary password must be changed at first sign-in,
  // like every other provisioned account; this bootstrap used to skip the flag.
  const claimed = await claimVin(admin, parsed.data.vin);
  if (!claimed.ok) {
    return claimed.reason === "taken"
      ? { status: "error", message: "That voter's card number is already registered.", fieldErrors: { vin: "Already registered." } }
      : { status: "error", message: VIN_INVALID, fieldErrors: { vin: VIN_INVALID } };
  }

  const account = await createAccount(admin, {
    email: parsed.data.email,
    profile: { role: "national_admin", full_name: parsed.data.full_name, vin_id: claimed.vin, partner_id: null },
  });
  if (!account.ok) {
    if (account.reason === "email_taken") {
      return { status: "error", message: "An account with that email already exists.", fieldErrors: { email: "Already in use." } };
    }
    return {
      status: "error",
      message: account.reason === "profile_failed" ? "Could not save the profile. Please try again." : "Could not create the account. Please try again.",
    };
  }
  const password = account.tempPassword;

  revalidatePath(PATH);
  return { status: "success", message: "National admin created.", tempPassword: password, email: parsed.data.email };
}

export async function deleteNationalAdmin(formData: FormData): Promise<void> {
  if (devOnly()) return;
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return;

  const admin = createAdminClient();
  // Only ever delete an account that is actually a national admin.
  const { data: target } = await admin.from("profiles").select("role").eq("id", id.data).maybeSingle();
  if (target?.role !== "national_admin") return;

  await admin.from("profiles").delete().eq("id", id.data);
  await admin.auth.admin.deleteUser(id.data);
  revalidatePath(PATH);
}
