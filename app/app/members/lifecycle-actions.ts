"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { callerForAction } from "@/lib/auth/caller";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notify";
import { logActivityAs } from "@/lib/activity";

// Membership lifecycle (T-008): active -> frozen -> (active | deleted).
// Every database change is a function in migration 0063 that checks the caller
// itself (own row for the member's steps; staff role and scope for reactivate
// and delete) and makes its writes in one transaction. The retention window
// lives there too. The app keeps only what is outside Postgres (the Storage
// photo, the Auth user) and the side effects (notifications, activity log).

// A failed lookup is an error, never a role (see lib/auth/caller.ts). Before,
// a failed profile read came back as role null, which slipped past the
// `role === "member"` refusals below.
async function caller() {
  const c = await callerForAction();
  if (!c.ok) return c;
  const supabase = await createClient();
  return { ok: true as const, supabase, userId: c.user.id, role: c.profile.role };
}

// ─────────────────────────── member: opt out / cancel ───────────────────────────

export type OptOutState = { status: "idle" | "success" | "error"; message?: string };

export async function requestOptOut(_prev: OptOutState, formData: FormData): Promise<OptOutState> {
  const c = await caller();
  if (!c.ok) return { status: "error", message: c.message };

  const reason = z.string().trim().max(500).optional().safeParse(formData.get("reason") || undefined);
  if (!reason.success) return { status: "error", message: "Keep the reason under 500 characters." };

  const { data, error } = await c.supabase.rpc("request_opt_out", { p_reason: reason.data });
  const member = data?.[0];
  if (error || !member) {
    if (error?.code === "42501") return { status: "error", message: "No membership record for this account." };
    if (error?.code === "P0002") return { status: "error", message: "Your membership is not active." };
    return { status: "error", message: "Could not process your request. Please try again." };
  }

  // Notify the registering leader that a member paused (N4).
  await notify([member.registered_by], {
    type: "opt_out",
    title: `${member.full_name} paused their membership`,
    body: "They can reactivate during the retention window, or you can reach out.",
    link: `/app/members/${member.member_id}`,
    createdBy: c.userId,
  });

  await logActivityAs(c.userId, {
    action: "member.paused",
    summary: `Paused their own membership (${member.full_name})`,
    subjectType: "member",
    subjectId: member.member_id,
  });

  revalidatePath("/app/profile");
  return { status: "success", message: "Your membership has been paused." };
}

// Member changes their mind during the retention window.
export async function cancelOptOut(): Promise<void> {
  const c = await caller();
  if (!c.ok) return;
  const { data, error } = await c.supabase.rpc("cancel_opt_out");
  const member = data?.[0];
  if (error || !member) {
    // e.g. the registering leader is already at capacity, so reactivation is refused.
    if (error) console.error("cancel_opt_out refused", error.code, error.message);
    return;
  }

  await notify([member.registered_by], {
    type: "opt_out",
    title: `${member.full_name} reactivated their membership`,
    link: `/app/members/${member.member_id}`,
    createdBy: c.userId,
  });
  await logActivityAs(c.userId, {
    action: "member.reactivated",
    summary: `Reactivated their own membership (${member.full_name})`,
    subjectType: "member",
    subjectId: member.member_id,
  });
  revalidatePath("/app/profile");
}

// ─────────────────────────── leader/admin: reactivate / delete ───────────────────────────

export async function reactivateMember(formData: FormData): Promise<void> {
  const c = await caller();
  // Mirrors the database rule so a member never makes the call.
  if (!c.ok || c.role === "member") return;
  const id = z.string().uuid().safeParse(formData.get("member_id"));
  if (!id.success) return;

  const { data, error } = await c.supabase.rpc("reactivate_member", { p_member: id.data });
  const member = data?.[0];
  if (error || !member) {
    if (error) console.error("reactivate_member refused", error.code, error.message);
    return;
  }

  // Notify the member that a leader/admin reactivated them (N4).
  if (member.user_id) {
    await notify([member.user_id], {
      type: "opt_out",
      title: "Your membership was reactivated",
      body: "Welcome back. Your membership is active again.",
      link: "/app/profile",
      createdBy: c.userId,
    });
  }
  await logActivityAs(c.userId, {
    action: "member.reactivated",
    summary: `Reactivated ${member.full_name}`,
    subjectType: "member",
    subjectId: id.data,
  });
  revalidatePath("/app/members");
}

export async function deleteMember(formData: FormData): Promise<void> {
  const c = await caller();
  if (!c.ok || c.role === "member") return;
  const id = z.string().uuid().safeParse(formData.get("member_id"));
  if (!id.success) return;

  // Erases PII, releases the VIN, removes a member-role login profile and
  // resolves the request, in one transaction, after checking scope and the
  // retention window. The name comes back from before the erasure, for the log.
  const { data, error } = await c.supabase.rpc("delete_member", { p_member: id.data });
  const removed = data?.[0];
  if (error || !removed) {
    if (error) console.error("delete_member refused", error.code, error.message);
    return;
  }

  // Outside Postgres, so after the commit. A failure here leaves an orphaned
  // file or Auth user with no profile, never a half-deleted member. Nothing
  // retries it yet (review F1/F2 follow-up), so the log carries what an
  // operator needs to finish the erasure by hand.
  const admin = createAdminClient();
  if (removed.passport_photo_url) {
    const { error: photoErr } = await admin.storage.from("member-photos").remove([removed.passport_photo_url]);
    if (photoErr) console.error("delete_member: photo not removed", { member: id.data, path: removed.passport_photo_url, error: photoErr.message });
  }
  if (removed.delete_auth_user) {
    const { error: authErr } = await admin.auth.admin.deleteUser(removed.delete_auth_user);
    if (authErr) console.error("delete_member: auth user not removed", { member: id.data, user: removed.delete_auth_user, code: authErr.code, error: authErr.message });
  }

  await logActivityAs(c.userId, {
    action: "member.removed",
    summary: `Removed ${removed.full_name}`,
    subjectType: "member",
    subjectId: id.data,
  });

  revalidatePath("/app/members");
}
