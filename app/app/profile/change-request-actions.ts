"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCaller, LOOKUP_FAILED_MESSAGE, SIGNED_OUT_MESSAGE } from "@/lib/auth/caller";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notify";
import { isChangeField, fieldLabel } from "@/app/app/members/change-request-fields";
import { emailField } from "@/lib/email";
import { FULL_NAME_MAX, FULL_NAME_MIN, FULL_NAME_TOO_LONG } from "@/lib/full-name";

// A member requests a correction to one of their details. It is stored pending;
// a state-level admin reviews it (see detail-actions.ts). The insert is the
// database function submit_change_request (migration 0062), which files it
// against the caller's own active member row: nobody can file for someone else.
export type ChangeReqState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
};

export async function submitChangeRequest(_prev: ChangeReqState, formData: FormData): Promise<ChangeReqState> {
  // Only the session is needed here; ownership is proven by the member read below.
  const caller = await getCaller();
  if (caller.status === "signed_out") return { status: "error", message: SIGNED_OUT_MESSAGE };
  if (caller.status === "error") return { status: "error", message: LOOKUP_FAILED_MESSAGE };
  const { user } = caller;
  const supabase = await createClient();

  const { data: member } = await supabase
    .from("members")
    .select("id, status, full_name, state_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!member) return { status: "error", message: "This is for members only." };
  if (member.status !== "active") return { status: "error", message: "Your membership is not active." };

  const field = String(formData.get("field") ?? "");
  let newValue = String(formData.get("new_value") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim() || null;

  if (!isChangeField(field)) return { status: "error", message: "Pick a field.", fieldErrors: { field: "Required." } };
  // A non-empty new value is mandatory for every field, so a correction can never
  // blank out a detail — in particular email, which is required for all members
  // as of CR-0025 and backs their app login.
  if (!newValue) return { status: "error", message: "Enter the new value.", fieldErrors: { new_value: "Required." } };
  if (field === "email") {
    const parsed = emailField().safeParse(newValue);
    if (!parsed.success) {
      return { status: "error", message: "Enter a valid email.", fieldErrors: { new_value: "Invalid email." } };
    }
    // Store lower-cased to match the case-insensitive unique index (migration 0030).
    newValue = parsed.data.toLowerCase();
  }
  if (field === "date_of_birth" && Number.isNaN(Date.parse(newValue))) {
    return { status: "error", message: "Enter a valid date.", fieldErrors: { new_value: "Enter a real date, like 14 5 1992." } };
  }

  // The checks above only shape the error messages. The authority is the
  // database function, which re-validates (it is callable directly).
  const { error } = await supabase.rpc("submit_change_request", {
    p_field: field,
    p_new_value: newValue,
    p_reason: reason ?? undefined,
  });
  if (error) {
    if (error.code === "23505") {
      return { status: "error", message: "You already have a pending request for that field." };
    }
    if (error.code === "22001") {
      return field === "full_name"
        ? { status: "error", message: `A name must be ${FULL_NAME_MIN} to ${FULL_NAME_MAX} characters.`, fieldErrors: { new_value: FULL_NAME_TOO_LONG } }
        : { status: "error", message: "That is too long. Keep it under 200 characters, and the reason under 500." };
    }
    if (error.code === "22007" || error.code === "22008") {
      return { status: "error", message: "Enter a valid date.", fieldErrors: { new_value: "Enter a real date, like 14 5 1992." } };
    }
    return { status: "error", message: "Could not submit your request. Please try again." };
  }

  // Reviewers are other people's profiles, which a member cannot read under
  // RLS; finding them is the one read that still needs the service role.
  const admin = createAdminClient();
  // Notify the state admin(s) for this member's state so they can review.
  const { data: reviewers } = await admin
    .from("profiles")
    .select("id")
    .eq("role", "state_admin")
    .eq("state_id", member.state_id);
  const reviewerIds = (reviewers ?? []).map((r) => r.id);
  if (reviewerIds.length > 0) {
    await notify(reviewerIds, {
      type: "change_request",
      title: `${member.full_name} requested a ${fieldLabel(field)} correction`,
      body: "Review it on their voter page.",
      link: `/app/members/${member.id}`,
      createdBy: user.id,
    });
  }

  revalidatePath("/app/profile");
  return { status: "success", message: "Request submitted. A coordinator will review it." };
}
