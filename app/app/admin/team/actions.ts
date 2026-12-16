"use server";

import { openStateFor } from "@/lib/states";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { callerForAction } from "@/lib/auth/caller";
import { createAdminClient } from "@/lib/supabase/admin";
import { manageableRoles, type Role } from "@/app/app/admin/new-account/tiers";
import { logActivityAs } from "@/lib/activity";

// Deactivate / reactivate a subordinate admin. Every admin manages every role
// that ranks below them (manageableRoles, the same rule as provisioning, and the
// same rule the database enforces). Authorization is re-checked in code: the target
// must be visible under RLS (the scope check) and its role must be one the
// caller manages. Deactivating sets the profile status AND bans the auth user so
// they can no longer sign in.
export async function setAdminStatus(formData: FormData): Promise<void> {
  // A failed lookup stops here, the same as a denial: this form has no message.
  const caller = await callerForAction();
  if (!caller.ok) return;
  const { user, profile: me } = caller;
  const supabase = await createClient();

  const manages = manageableRoles(me.role as Role);
  if (manages.length === 0) return; // this role manages no one

  const id = z.string().uuid().safeParse(formData.get("profile_id"));
  if (!id.success || id.data === user.id) return; // never act on self
  const active = formData.get("active") === "true";

  // RLS-scoped read = the scope check; the role must be one the caller manages.
  const { data: target } = await supabase
    .from("profiles")
    .select("id, role, full_name, state_id")
    .eq("id", id.data)
    .maybeSingle();
  if (!target || !manages.includes(target.role)) return;

  const admin = createAdminClient();
  await admin.from("profiles").update({ status: active ? "active" : "inactive" }).eq("id", target.id);
  await admin.auth.admin.updateUserById(target.id, { ban_duration: active ? "none" : "876000h" });

  await logActivityAs(user.id, {
    action: active ? "account.reactivated" : "account.deactivated",
    summary: `${active ? "Reactivated" : "Deactivated"} ${target.full_name ?? "an account"}`,
    subjectType: "profile",
    subjectId: target.id,
  });

  // Deactivating the last state admin closed their state in the database (0031).
  // Reactivating them reopens it, unless an admin closed it by hand (0061).
  if (active && target.role === "state_admin" && target.state_id) {
    await openStateFor(user.id, target.state_id);
  }

  revalidatePath("/app/admin/team");
}

export type DeleteAccountState = { status: "idle" | "error"; message?: string };

// Permanently delete a direct subordinate's account. Deactivation is the norm;
// this is the irreversible door, so it is gated three ways: the same role check
// as above, a typed confirmation of the person's name, and a refusal while they
// still have members. That last one is also enforced by the database
// (members.registered_by is ON DELETE RESTRICT) so this can never orphan a
// member; the check here exists to say why in plain words instead of surfacing a
// constraint error. Deleting the auth user cascades to their profile.
export async function deleteAdminAccount(
  _prev: DeleteAccountState,
  formData: FormData,
): Promise<DeleteAccountState> {
  // A failed lookup is an error, never a role (see lib/auth/caller.ts).
  const caller = await callerForAction();
  if (!caller.ok) return { status: "error", message: caller.message };
  const { user, profile: me } = caller;
  const supabase = await createClient();

  const manages = manageableRoles(me.role as Role);
  if (manages.length === 0) return { status: "error", message: "Your role does not manage accounts." };

  const id = z.string().uuid().safeParse(formData.get("profile_id"));
  if (!id.success) return { status: "error", message: "Invalid account." };
  if (id.data === user.id) return { status: "error", message: "You cannot delete your own account." };

  // RLS-scoped read = the scope check; the role must be one the caller manages.
  const { data: target } = await supabase
    .from("profiles")
    .select("id, role, full_name")
    .eq("id", id.data)
    .maybeSingle();
  if (!target || !manages.includes(target.role)) {
    return { status: "error", message: "That account is not yours to delete." };
  }

  // Typed confirmation: the name must match exactly (case and spacing forgiven).
  const typed = String(formData.get("confirm_name") ?? "").trim().toLowerCase();
  if (typed !== (target.full_name ?? "").trim().toLowerCase()) {
    return { status: "error", message: "The name you typed does not match. Nothing was deleted." };
  }

  const admin = createAdminClient();
  const { count } = await admin
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("registered_by", target.id);
  if (count && count > 0) {
    return {
      status: "error",
      message: `${target.full_name} still has ${count} member${count === 1 ? "" : "s"}. Reassign or remove them first, then delete this account.`,
    };
  }

  const { error } = await admin.auth.admin.deleteUser(target.id);
  if (error) return { status: "error", message: "Could not delete the account. Please try again." };

  // Logged after the fact: actor_id survives, but the subject no longer exists,
  // which is exactly why the log carries names rather than only foreign keys.
  await logActivityAs(user.id, {
    action: "account.deleted",
    summary: `Permanently deleted the account of ${target.full_name ?? "an account"}`,
    subjectType: "profile",
    subjectId: null,
  });

  revalidatePath("/app/admin/team");
  return { status: "idle" };
}
