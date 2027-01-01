"use server";

import { openStateFor } from "@/lib/states";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { callerForAction } from "@/lib/auth/caller";
import { createAdminClient } from "@/lib/supabase/admin";
import { manageableRoles, type Role } from "@/app/app/admin/new-account/tiers";
import { logActivityAs } from "@/lib/activity";
import { stillHolds } from "@/lib/still-holds";

export type TeamResult = { ok: true } | { ok: false; message: string };
const no = (message: string) => ({ ok: false as const, message });

// Who the caller is, and the person they are acting on. Authorization is checked
// here because the writes below need the service role: the person must be visible
// under RLS (the scope check) and hold a role the caller manages, the same rule
// as provisioning and the one the database enforces.
async function teammate(formData: FormData) {
  const caller = await callerForAction();
  if (!caller.ok) return no(caller.message);
  const { user, profile: me } = caller;

  const id = z.string().uuid().safeParse(formData.get("profile_id"));
  if (!id.success) return no("That account could not be found.");
  if (id.data === user.id) return no("You cannot do this to your own account.");

  const supabase = await createClient();
  const { data: target, error } = await supabase
    .from("profiles")
    .select("id, role, full_name, state_id, status")
    .eq("id", id.data)
    .maybeSingle();
  if (error) {
    console.error(`[team] lookup failed: ${error.code}`);
    return no("Could not check this account. Nothing was changed. Try again.");
  }
  if (!target || !manageableRoles(me.role as Role).includes(target.role)) {
    return no("That account is no longer in your team. Reload the page.");
  }
  return { ok: true as const, me: user.id, target, name: target.full_name ?? "This person" };
}

// Pause or reactivate someone. Pausing bans the login AND marks the profile, so
// they can no longer sign in. Both must happen: if the second fails, the first is
// undone, and the caller is told.
export async function setAdminStatus(formData: FormData): Promise<TeamResult> {
  const found = await teammate(formData);
  if (!found.ok) return found;
  const { me, target, name } = found;
  const active = formData.get("active") === "true";
  const failed = no(`Could not ${active ? "reactivate" : "pause"} ${name}. Nothing was changed. Try again.`);

  const admin = createAdminClient();
  const login = (on: boolean) =>
    admin.auth.admin.updateUserById(target.id, { ban_duration: on ? "none" : "876000h" });

  const banned = await login(active);
  if (banned.error) {
    console.error(`[team] login switch failed: ${banned.error.code}`);
    return failed;
  }
  const { error } = await admin
    .from("profiles")
    .update({ status: active ? "active" : "inactive" })
    .eq("id", target.id);
  if (error) {
    console.error(`[team] status update failed: ${error.code}`);
    // Back to what it was, which a stale list may not have shown.
    const undone = await login(target.status === "active");
    if (undone.error) {
      console.error(`[team] undoing the login switch failed: ${undone.error.code}`);
      return no(`This only half worked for ${name}: their sign-in may not match the list. Try again in a moment.`);
    }
    // Active staff must have a voter's card number (0024). Some old accounts do not.
    if (error.message.includes("profiles_vin_required")) {
      return no(`${name} has no voter's card number (VIN) on record, so their account cannot be reactivated.`);
    }
    return failed;
  }

  await logActivityAs(me, {
    action: active ? "account.reactivated" : "account.deactivated",
    summary: `${active ? "Reactivated" : "Paused"} the account of ${target.full_name ?? "someone"}`,
    subjectType: "profile",
    subjectId: target.id,
  });

  // Pausing the last state admin closed their state in the database (0031).
  // Reactivating them reopens it, unless an admin closed it by hand (0061).
  if (active && target.role === "state_admin" && target.state_id) {
    await openStateFor(me, target.state_id);
  }

  revalidatePath("/app/admin/team");
  return { ok: true };
}

// Permanently delete someone's account. Pausing is the norm; this is the
// irreversible door, so it is gated three ways: the check above, a typed
// confirmation of the person's name, and a refusal while they still have voters.
// That last one is also enforced by the database (members.registered_by is ON
// DELETE RESTRICT) so this can never orphan a voter; the check here exists to say
// why in plain words. Deleting the auth user cascades to their profile.
export async function deleteAdminAccount(formData: FormData): Promise<TeamResult> {
  const found = await teammate(formData);
  if (!found.ok) return found;
  const { me, target, name } = found;

  // Typed confirmation: the name must match exactly (case and spacing forgiven).
  const typed = String(formData.get("confirm_name") ?? "").trim().toLowerCase();
  if (!typed || typed !== (target.full_name ?? "").trim().toLowerCase()) {
    return no("The name you typed does not match. Nothing was deleted.");
  }

  const admin = createAdminClient();
  const held = await admin.from("members").select("id", { count: "exact", head: true }).eq("registered_by", target.id);
  if (held.error || held.count === null) {
    console.error(`[team] voter count failed: ${held.error?.code}`);
    return no("Could not check whether they still have voters. Nothing was deleted. Try again.");
  }
  if (held.count > 0) return no(await stillHolds(admin, target.id, name, held.count, "delete"));

  const { error } = await admin.auth.admin.deleteUser(target.id);
  if (error) {
    console.error(`[team] delete failed: ${error.code}`);
    return no(`Could not delete ${name}'s account. Try again.`);
  }

  // Logged after the fact: actor_id survives, but the subject no longer exists,
  // which is exactly why the log carries names rather than only foreign keys.
  await logActivityAs(me, {
    action: "account.deleted",
    summary: `Permanently deleted the account of ${target.full_name ?? "someone"}`,
    subjectType: "profile",
    subjectId: null,
  });

  revalidatePath("/app/admin/team");
  return { ok: true };
}
