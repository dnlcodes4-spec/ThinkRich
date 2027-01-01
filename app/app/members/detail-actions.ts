"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { callerForAction } from "@/lib/auth/caller";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notify";
import { logActivityAs } from "@/lib/activity";
import { canReviewCorrections } from "@/lib/roles";
import { isChangeField, fieldLabel } from "./change-request-fields";

// Leader/admin actions on a single member: upload their passport photo, and
// review their change requests. The photo upload uses the service role with
// authz re-checked in code (the member is visible under RLS, which is the scope
// check). Change-request review is a database function that checks role and
// scope itself (migration 0062).

const PHOTO_BUCKET = "member-photos";
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 5 * 1024 * 1024;

export type LeaderPhotoState = { status: "idle" | "success" | "error"; message?: string };

export async function uploadMemberPhotoByLeader(
  _prev: LeaderPhotoState,
  formData: FormData,
): Promise<LeaderPhotoState> {
  // A failed lookup is an error, never a role (see lib/auth/caller.ts).
  const caller = await callerForAction();
  if (!caller.ok) return { status: "error", message: caller.message };
  const { profile: me } = caller;
  const supabase = await createClient();
  if (me.role === "member") return { status: "error", message: "You cannot manage voter photos." };

  const memberId = z.string().uuid().safeParse(formData.get("member_id"));
  if (!memberId.success) return { status: "error", message: "Invalid voter." };

  // RLS-scoped read = the scope check.
  const { data: member } = await supabase
    .from("members")
    .select("id, passport_photo_url, status")
    .eq("id", memberId.data)
    .maybeSingle();
  if (!member) return { status: "error", message: "Voter not found." };
  if (member.status === "deleted") return { status: "error", message: "This voter is not active." };

  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { status: "error", message: "Choose a photo." };
  if (!EXT[file.type]) return { status: "error", message: "Use a JPEG, PNG, or WebP image." };
  if (file.size > MAX_BYTES) return { status: "error", message: "The image must be 5 MB or smaller." };

  const admin = createAdminClient();
  const path = `${memberId.data}/passport-${Date.now()}.${EXT[file.type]}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { error: upErr } = await admin.storage.from(PHOTO_BUCKET).upload(path, bytes, { contentType: file.type });
  if (upErr) return { status: "error", message: "Upload failed. Please try again." };

  const { error: dbErr } = await admin.from("members").update({ passport_photo_url: path }).eq("id", member.id);
  if (dbErr) {
    await admin.storage.from(PHOTO_BUCKET).remove([path]);
    return { status: "error", message: "Could not save the photo. Please try again." };
  }
  if (member.passport_photo_url && member.passport_photo_url !== path) {
    await admin.storage.from(PHOTO_BUCKET).remove([member.passport_photo_url]);
  }

  revalidatePath(`/app/members/${member.id}`);
  return { status: "success", message: "Photo updated." };
}

// Approve (apply the value) or reject a member's change request.
// The database does the authorization and the write (review_change_request,
// migration 0062): reviewer role, scope, "still pending", and value + decision
// in one transaction. The app keeps only the side effects: log and notify.
/**
 * `told`: the person got a notification about it. `signIn`: for an approved email,
 * whether the email they sign in with changed too.
 */
export type ReviewResult = { ok: true; told: boolean; signIn?: boolean } | { ok: false; message: string };
const refused = (message: string): ReviewResult => ({ ok: false, message });

/** What to tell the reviewer when the database says no. Nothing was written. */
function whyRefused(error: { code: string; message: string } | null): ReviewResult {
  if (error?.code === "42501") return refused("You cannot decide this request.");
  if (error?.code === "23505") {
    return refused("Someone else already uses this email. Decline it, or ask them for a different one.");
  }
  if (error?.code === "P0002") {
    return error.message.includes("deleted")
      ? refused("This person was removed, so there is nothing to change. Decline the request instead.")
      : refused("Someone has already decided this request. Reload the page.");
  }
  // members_min_age (0006) has no code of its own.
  if (error?.message.includes("18 years")) return refused("With this date they would be under 18.");
  return refused("Nothing was changed. Please try again.");
}

export async function reviewChangeRequest(formData: FormData): Promise<ReviewResult> {
  // A failed lookup stops here, the same as a denial.
  const caller = await callerForAction();
  if (!caller.ok) return refused(caller.message);
  const { user, profile: me } = caller;
  // Mirrors the database rule so a role that cannot review never makes the call.
  if (!canReviewCorrections(me.role)) return refused("You cannot decide this request.");

  const id = z.string().uuid().safeParse(formData.get("request_id"));
  const decision = String(formData.get("decision") ?? "");
  if (!id.success || (decision !== "approve" && decision !== "reject")) return refused("Request not found.");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("review_change_request", {
    p_request: id.data,
    p_decision: decision,
  });
  // Refused (out of scope, no longer pending) or the apply failed (age rule,
  // email taken): nothing was written, the request stays as it was.
  const req = data?.[0];
  if (error || !req) {
    // Visible to operators: an approval can fail on the age rule or a taken email.
    if (error) console.error("review_change_request refused", error.code, error.message);
    return whyRefused(error);
  }

  const label = isChangeField(req.field) ? fieldLabel(req.field) : req.field;
  await logActivityAs(user.id, {
    action: decision === "approve" ? "correction.approved" : "correction.declined",
    summary: `${decision === "approve" ? "Applied" : "Declined"} a ${label} correction`,
    subjectType: "member",
    subjectId: req.member_id,
  });

  // They sign in with their email, so an approved one has to change there too
  // (CR-0035). The address comes from the request, which only the account's owner
  // can write (0062). Never from members.email: staff can edit that column, so one
  // of them could slip in their own address and take the account over.
  let signIn: boolean | undefined;
  if (decision === "approve" && req.field === "email" && req.member_user_id) {
    const now = await supabase.from("change_requests").select("new_value").eq("id", id.data).maybeSingle();
    const email = now.data?.new_value?.trim().toLowerCase();
    const changed = email
      ? await createAdminClient().auth.admin.updateUserById(req.member_user_id, { email, email_confirm: true })
      : null;
    signIn = !!changed && !changed.error;
    if (!signIn) console.error(`review_change_request: sign-in email not changed: ${now.error?.code ?? changed?.error?.code}`);
  }

  // Notify the member of the decision (N3), if they have a login. The decision is
  // already saved, so a message that fails is reported, never thrown.
  let told = false;
  if (req.member_user_id) {
    try {
      await notify([req.member_user_id], {
        type: "change_request",
        title: decision === "approve" ? `Your ${label} change was approved` : `Your ${label} change was declined`,
        body:
          decision !== "approve"
            ? undefined
            : signIn === undefined
              ? `Your ${label} has been updated.`
              : signIn
                ? "From now on, sign in with your new email."
                : "Your record has the new email. Keep signing in with your old one for now.",
        link: "/app/profile",
        createdBy: user.id,
      });
      told = true;
    } catch (e) {
      console.error("review_change_request: member not notified", e instanceof Error ? e.message : e);
    }
  }

  revalidatePath(`/app/members/${req.member_id}`);
  revalidatePath("/app/members");
  // The review queue and the Home KPI both count pending requests.
  revalidatePath("/app/corrections");
  revalidatePath("/app");
  return { ok: true, told, ...(signIn === undefined ? {} : { signIn }) };
}
