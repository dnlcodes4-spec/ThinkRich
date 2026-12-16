"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { callerForAction } from "@/lib/auth/caller";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notify";
import { logActivityAs } from "@/lib/activity";

// Membership lifecycle (T-008): active -> frozen -> (active | deleted).
// Members can't update their own row under RLS, and permanent deletion erases
// PII across two systems (Postgres + Storage + Auth), so every transition runs
// through the service role. Authorization is re-checked in code: member-initiated
// actions confirm the row is the caller's own; leader/admin actions reuse RLS
// visibility (if the caller can read the member, they're in scope) and refuse
// members. The DB status-transition trigger is the backstop for all of it.

// Retention window before a frozen membership can be permanently deleted.
// NOTE: 30 days is our default; the client has not confirmed a retention policy.
const RETENTION_DAYS = 30;

const nowIso = () => new Date().toISOString();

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
  const reasonText = reason.success ? (reason.data ?? null) : null;

  const { data: member } = await c.supabase
    .from("members")
    .select("id, status, full_name, registered_by")
    .eq("user_id", c.userId)
    .maybeSingle();
  if (!member) return { status: "error", message: "No membership record for this account." };
  if (member.status !== "active") return { status: "error", message: "Your membership is not active." };

  const admin = createAdminClient();
  const retentionUntil = new Date(Date.now() + RETENTION_DAYS * 86400000).toISOString();

  const { error: freezeErr } = await admin
    .from("members")
    .update({ status: "frozen", frozen_at: nowIso() })
    .eq("id", member.id);
  if (freezeErr) return { status: "error", message: "Could not process your request. Please try again." };

  const { error: reqErr } = await admin.from("opt_out_requests").insert({
    member_id: member.id,
    reason: reasonText,
    status: "frozen",
    retention_until: retentionUntil,
    requested_at: nowIso(),
  });
  if (reqErr) {
    await admin.from("members").update({ status: "active", frozen_at: null }).eq("id", member.id);
    return { status: "error", message: "Could not process your request. Please try again." };
  }

  // Notify the registering leader that a member paused (N4).
  await notify([member.registered_by], {
    type: "opt_out",
    title: `${member.full_name} paused their membership`,
    body: "They can reactivate during the retention window, or you can reach out.",
    link: `/app/members/${member.id}`,
    createdBy: c.userId,
  });

  await logActivityAs(c.userId, {
    action: "member.paused",
    summary: `Paused their own membership (${member.full_name})`,
    subjectType: "member",
    subjectId: member.id,
  });

  revalidatePath("/app/profile");
  return { status: "success", message: "Your membership has been paused." };
}

// Member changes their mind during the retention window.
export async function cancelOptOut(): Promise<void> {
  const c = await caller();
  if (!c.ok) return;
  const { data: member } = await c.supabase
    .from("members")
    .select("id, status, full_name, registered_by")
    .eq("user_id", c.userId)
    .maybeSingle();
  if (!member || member.status !== "frozen") return;

  const admin = createAdminClient();
  await admin.from("members").update({ status: "active", frozen_at: null }).eq("id", member.id);
  await admin
    .from("opt_out_requests")
    .update({ status: "reactivated", resolved_at: nowIso(), resolved_by: c.userId })
    .eq("member_id", member.id)
    .eq("status", "frozen");
  await notify([member.registered_by], {
    type: "opt_out",
    title: `${member.full_name} reactivated their membership`,
    link: `/app/members/${member.id}`,
    createdBy: c.userId,
  });
  await logActivityAs(c.userId, {
    action: "member.reactivated",
    summary: `Reactivated their own membership (${member.full_name})`,
    subjectType: "member",
    subjectId: member.id,
  });
  revalidatePath("/app/profile");
}

// ─────────────────────────── leader/admin: reactivate / delete ───────────────────────────

export async function reactivateMember(formData: FormData): Promise<void> {
  const c = await caller();
  if (!c.ok || c.role === "member") return;
  const id = z.string().uuid().safeParse(formData.get("member_id"));
  if (!id.success) return;

  // RLS-scoped read = the scope check.
  const { data: member } = await c.supabase
    .from("members")
    .select("id, status, user_id, full_name")
    .eq("id", id.data)
    .maybeSingle();
  if (!member || member.status !== "frozen") return;

  const admin = createAdminClient();
  await admin.from("members").update({ status: "active", frozen_at: null }).eq("id", member.id);
  await admin
    .from("opt_out_requests")
    .update({ status: "reactivated", resolved_at: nowIso(), resolved_by: c.userId })
    .eq("member_id", member.id)
    .eq("status", "frozen");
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
    subjectId: member.id,
  });
  revalidatePath("/app/members");
}

export async function deleteMember(formData: FormData): Promise<void> {
  const c = await caller();
  if (!c.ok || c.role === "member") return;
  const id = z.string().uuid().safeParse(formData.get("member_id"));
  if (!id.success) return;

  const { data: member } = await c.supabase
    .from("members")
    .select("id, status, user_id, passport_photo_url, vin_id, full_name")
    .eq("id", id.data)
    .maybeSingle();
  if (!member || member.status !== "frozen") return;
  // Capture the name before the row is anonymised below, for the activity log.
  const removedName = member.full_name;

  // Retention gate: only permanently delete after the window has elapsed.
  const { data: req } = await c.supabase
    .from("opt_out_requests")
    .select("id, retention_until")
    .eq("member_id", member.id)
    .eq("status", "frozen")
    .maybeSingle();
  if (!req || new Date(req.retention_until) > new Date()) return;

  const admin = createAdminClient();
  // Erase PII; keep the immutable membership number + geography as a tombstone.
  await admin
    .from("members")
    .update({
      status: "deleted",
      deleted_at: nowIso(),
      full_name: "(deleted)",
      nin: null,
      vin_id: null,
      email: null,
      date_of_birth: null,
      account_number: null,
      account_name: null,
      bank_name: null,
      passport_photo_url: null,
      user_id: null,
    })
    .eq("id", member.id);

  // Release the voter ID. A bare VIN still identifies a real person against
  // INEC's register, so leaving the row behind would defeat the erasure this
  // function exists to perform. It is a shared row (ADR-0015), so it is only
  // removed once nothing else points at it; the FK is ON DELETE RESTRICT, which
  // makes a mistake here fail loudly rather than cascade.
  if (member.vin_id) {
    const [{ count: memberRefs }, { count: profileRefs }] = await Promise.all([
      admin.from("members").select("id", { count: "exact", head: true }).eq("vin_id", member.vin_id),
      admin.from("profiles").select("id", { count: "exact", head: true }).eq("vin_id", member.vin_id),
    ]);
    if ((memberRefs ?? 0) === 0 && (profileRefs ?? 0) === 0) {
      await admin.from("voter_ids").delete().eq("vin", member.vin_id);
    }
  }

  if (member.passport_photo_url) {
    await admin.storage.from("member-photos").remove([member.passport_photo_url]);
  }
  // Revoke their login too.
  if (member.user_id) {
    await admin.from("profiles").delete().eq("id", member.user_id);
    await admin.auth.admin.deleteUser(member.user_id);
  }
  await admin
    .from("opt_out_requests")
    .update({ status: "deleted", resolved_at: nowIso(), resolved_by: c.userId })
    .eq("id", req.id);

  await logActivityAs(c.userId, {
    action: "member.removed",
    summary: `Removed ${removedName}`,
    subjectType: "member",
    subjectId: member.id,
  });

  revalidatePath("/app/members");
}
