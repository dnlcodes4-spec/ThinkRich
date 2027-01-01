"use server";

import { z } from "zod";
import { fullNameField } from "@/lib/full-name";
import { zodFail } from "@/lib/action-state";
import { emailField } from "@/lib/email";
import { createClient } from "@/lib/supabase/server";
import { getCaller } from "@/lib/auth/caller";
import { createAdminClient, isAdminConfigured, ADMIN_NOT_CONFIGURED } from "@/lib/supabase/admin";
import { claimVin, createAccount as createLoginAndProfile } from "@/lib/accounts";
import type { Database } from "@/lib/database.types";
import { openStateFor } from "@/lib/states";
import { allowedTargets, LEVEL_LABEL, PLACE, PLACE_ORDER, ROLE_LEVEL, type Role } from "./tiers";
import { normalizeVin, VIN_INVALID } from "@/lib/vin";
import { normalizePhone, PHONE_INVALID } from "@/lib/phone";
import { logActivityAs } from "@/lib/activity";
import { roleLabel } from "@/lib/terms";

// Provisioning authorization, re-checked here because the service role bypasses
// RLS. Three rules, the same ones profiles_insert (0046) enforces:
//   1. the target role must rank strictly BELOW the caller's;
//   2. the target's geographic path must sit inside the caller's own scope;
//   3. the target joins the caller's own partition (partner_id), and a partner's
//      accounts stay inside its state ceiling.
// For a national admin rule 2 is vacuous: their scope is the country, so any
// path passes. That is deliberate, not an oversight. Rule 3 is why a partner
// admin, who has no geography, is still contained (review finding F6).

const schema = z.object({
  full_name: fullNameField("Enter the person's full name."),
  email: emailField(),
  // CR-0009 item 1: "before registering any admin, include voter card number".
  vin: z.string().trim().min(1, "Enter the voter's card number (VIN)."),
  // CR-0017 item 1: phone required on every creation form.
  phone: z.string().trim().min(1, "Enter the phone number."),
  target_role: z.string().min(1, "Choose a role."),
  state_id: z.string().uuid().optional(),
  lga_id: z.string().uuid().optional(),
  ward_id: z.string().uuid().optional(),
  polling_unit_id: z.string().uuid().optional(),
});

export type CreateAccountState = {
  status: "idle" | "success" | "error";
  message?: string;
  tempPassword?: string;
  email?: string;
  role?: string;
  fieldErrors?: Record<string, string>;
};

function str(fd: FormData, key: string) {
  const v = fd.get(key);
  return typeof v === "string" && v.trim() !== "" ? v : undefined;
}

export async function createAccount(
  _prev: CreateAccountState,
  formData: FormData,
): Promise<CreateAccountState> {
  // A failed lookup is an error, never a role (see lib/auth/caller.ts).
  const caller = await getCaller();
  if (caller.status === "signed_out") return { status: "error", message: "You must be signed in." };
  if (caller.status === "error") {
    return { status: "error", message: "We could not confirm your account just now. Please try again." };
  }
  if (caller.status === "no_profile") return { status: "error", message: "Your profile was not found." };
  const { user, profile: me } = caller;
  if (!isAdminConfigured()) return { status: "error", message: ADMIN_NOT_CONFIGURED };

  // Rule 3, part one: the caller's partition. Read the partner through the
  // caller's own session (partners_select lets a partner admin see their own).
  // A missing row is refused, never treated as "core": falling back to core is
  // exactly the leak this guards against.
  const partnerId = me.partner_id ?? null;
  let partnerCeiling: string | null = null;
  if (partnerId) {
    const supabase = await createClient();
    const { data: partner } = await supabase
      .from("partners")
      .select("kind, status, scope_state_id")
      .eq("id", partnerId)
      .maybeSingle();
    if (!partner) {
      return { status: "error", message: "We could not load your organisation. Please try again." };
    }
    if (partner.status !== "active") {
      return { status: "error", message: "Your organisation is suspended, so it cannot add accounts." };
    }
    // No RLS or trigger enforces this one: the action is the only guard.
    if (partner.kind === "community") {
      return { status: "error", message: "Community partners do not have sub-accounts." };
    }
    partnerCeiling = partner.scope_state_id;
  }

  const parsed = schema.safeParse({
    full_name: formData.get("full_name"),
    email: formData.get("email"),
    vin: formData.get("vin"),
    phone: formData.get("phone"),
    target_role: str(formData, "target_role") ?? "",
    state_id: str(formData, "state_id"),
    lga_id: str(formData, "lga_id"),
    ward_id: str(formData, "ward_id"),
    polling_unit_id: str(formData, "polling_unit_id"),
  });

  // Rule 1: is this a role the caller may create at all?
  const wanted = str(formData, "target_role");
  const target = allowedTargets(me.role as Role).find((t) => t.role === wanted);
  if (wanted && !target) return { status: "error", message: "Your role cannot create that kind of account." };
  if (target?.role === "partner_admin") {
    return { status: "error", message: "A partner's admin is created with their organisation, under Partners." };
  }

  // The whole form is on one page, so everything wrong with it is said at once.
  const wrong: Record<string, string> = parsed.success ? {} : { ...zodFail(parsed.error).fieldErrors };
  // Normalise server-side. The field mirrors this as you type, but the database
  // is what has to be right: `voter_ids.vin` is a primary key, so an unsanitised
  // value would silently create a second row for the same card.
  const vin = normalizeVin(str(formData, "vin") ?? "");
  if (!vin) wrong.vin ??= VIN_INVALID;
  const phone = normalizePhone(str(formData, "phone") ?? "");
  if (!phone) wrong.phone ??= PHONE_INVALID;
  // The widest place still to choose: the ones below it cannot be chosen yet.
  const level = target ? ROLE_LEVEL[target.role] : null;
  const levels = level ? PLACE_ORDER.slice(0, PLACE_ORDER.indexOf(level) + 1) : [];
  const first = levels.find((l) => !str(formData, PLACE[l].column));
  if (first) {
    wrong[PLACE[first].column] ??= `Choose ${first === "lga" ? "an LGA" : `a ${LEVEL_LABEL[first].toLowerCase()}`}.`;
  }
  if (!parsed.success || !target || !vin || !phone || Object.keys(wrong).length > 0) {
    return { status: "error", message: Object.values(wrong).join("\n"), fieldErrors: wrong };
  }
  const d = parsed.data;

  const admin = createAdminClient();

  // Resolve and verify the full path bottom-up, so every level is genuinely the
  // child of the one above it (no stitching an LGA onto the wrong state).
  let scope: Pick<
    Database["public"]["Tables"]["profiles"]["Insert"],
    "state_id" | "lga_id" | "ward_id" | "polling_unit_id"
  > = { state_id: null, lga_id: null, ward_id: null, polling_unit_id: null };

  // Each level's own place is there: the check above asked for it.
  if (level === "state") {
    const { data } = await admin.from("states").select("id").eq("id", d.state_id!).maybeSingle();
    if (!data) return { status: "error", message: "That state is not valid.", fieldErrors: { state_id: "That state is not valid." } };
    scope.state_id = d.state_id;
  } else if (level === "lga") {
    const { data } = await admin.from("lgas").select("id, state_id").eq("id", d.lga_id!).maybeSingle();
    if (!data) return { status: "error", message: "That LGA is not valid.", fieldErrors: { lga_id: "That LGA is not valid." } };
    scope = { state_id: data.state_id, lga_id: data.id, ward_id: null, polling_unit_id: null };
  } else if (level === "ward") {
    const { data } = await admin
      .from("wards")
      .select("id, lga_id, lgas(state_id)")
      .eq("id", d.ward_id!)
      .maybeSingle();
    if (!data) return { status: "error", message: "That ward is not valid.", fieldErrors: { ward_id: "That ward is not valid." } };
    const st = (data.lgas as { state_id?: string } | null)?.state_id ?? null;
    scope = { state_id: st, lga_id: data.lga_id, ward_id: data.id, polling_unit_id: null };
  } else if (level === "polling_unit") {
    const { data } = await admin
      .from("polling_units")
      .select("id, ward_id, wards(lga_id, lgas(state_id))")
      .eq("id", d.polling_unit_id!)
      .maybeSingle();
    if (!data) return { status: "error", message: "That polling unit is not valid.", fieldErrors: { polling_unit_id: "That polling unit is not valid." } };
    const w = data.wards as { lga_id?: string; lgas?: { state_id?: string } } | null;
    scope = {
      state_id: w?.lgas?.state_id ?? null,
      lga_id: w?.lga_id ?? null,
      ward_id: data.ward_id,
      polling_unit_id: data.id,
    };
  }

  // The area is read from the narrowest place. If the ones above it say something
  // else, the form was not showing where the account would really go.
  if (levels.some((l) => scope[PLACE[l].column] !== d[PLACE[l].column])) {
    return { status: "error", message: "Those places do not belong together. Choose the area again." };
  }

  // Rule 2: may the caller create this profile here? The profile is written
  // with the service role below, so RLS never sees it: this is the guard, not a
  // nicety. It is asked of the database through the caller's own session, and
  // answered by the profiles_insert policy's own predicate (0069): rank,
  // partner partition and area, exactly as an RLS insert would be judged.
  const userClient = await createClient();
  const { data: allowed, error: allowedErr } = await userClient.rpc("can_create_profile", {
    p_role: target.role,
    ...(scope.state_id ? { p_state: scope.state_id } : {}),
    ...(scope.lga_id ? { p_lga: scope.lga_id } : {}),
    ...(scope.ward_id ? { p_ward: scope.ward_id } : {}),
    ...(scope.polling_unit_id ? { p_pu: scope.polling_unit_id } : {}),
    ...(partnerId ? { p_partner: partnerId } : {}),
  });
  if (allowedErr) {
    console.error(`[new-account] can_create_profile failed: ${allowedErr.code}`);
    return { status: "error", message: "We could not check that area just now. Please try again." };
  }
  if (!allowed) {
    return { status: "error", message: "That area is outside your own." };
  }

  // Rule 3, part two: a partner with a state ceiling cannot place anyone outside
  // it. enforce_partner_ceiling (0049) would reject the insert anyway, but only
  // after a login had been created; checking here gives a clear error first.
  if (partnerCeiling && scope.state_id !== partnerCeiling) {
    return {
      status: "error",
      message: "That state is outside your organisation's area.",
    };
  }

  // Refuse early if this card already belongs to someone, so we do not create an
  // auth user we are about to throw away (lib/accounts.ts, review F7 item 1).
  const claimed = await claimVin(admin, vin);
  if (!claimed.ok) {
    return claimed.reason === "taken"
      ? { status: "error", message: "That voter's card number is already registered.", fieldErrors: { vin: "That voter's card number is already registered." } }
      : { status: "error", message: VIN_INVALID, fieldErrors: { vin: VIN_INVALID } };
  }

  // Create the auth user, then the profile; the user is rolled back if the profile fails.
  const account = await createLoginAndProfile(admin, {
    email: d.email,
    profile: {
      role: target.role,
      full_name: d.full_name,
      vin_id: claimed.vin,
      phone,
      // Taken only from the caller's profile, never from the form. Core callers
      // insert null exactly as before.
      partner_id: partnerId,
      ...scope,
    },
  });
  if (!account.ok) {
    if (account.reason === "email_taken") {
      return { status: "error", message: "An account with that email already exists.", fieldErrors: { email: "An account with that email already exists." } };
    }
    return {
      status: "error",
      message:
        account.reason === "profile_failed"
          ? "Could not save the account profile. Please try again."
          : "Could not create the account. Please try again.",
    };
  }

  await logActivityAs(user.id, {
    action: "account.created",
    summary: `Created ${d.full_name}'s account (${roleLabel(target.role)})`,
    subjectType: "account",
    subjectId: account.userId,
    stateId: scope.state_id ?? null,
  });

  // Assigning a state admin activates that state (T-019: "active once a State Admin
  // is assigned"). Losing the last one closes it again, in the database: see
  // migration 0031_state_closes_without_admin.sql.
  if (target.role === "state_admin" && scope.state_id) {
    await openStateFor(user.id, scope.state_id);
  }

  return {
    status: "success",
    message: "Account created.",
    tempPassword: account.tempPassword,
    email: d.email,
    role: target.role,
  };
}
