"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireCaller } from "@/lib/auth/caller";
import { notify } from "@/lib/notify";
import { logActivityAs } from "@/lib/activity";

// Bulk notify a selected set of voters (CR-0031). Authorization stays in the
// database: the selected ids are re-fetched under the CALLER'S RLS-scoped client,
// so a caller can only ever message voters they are already allowed to see. Only
// voters with a login receive an in-app notification; the rest are reported as
// skipped. notify() (lib/notify) does the insert + push with the service role,
// which is why the scope check happens here first.

export type BulkNotifyState = { status: "idle" | "error" | "success"; message?: string };

const MAX_IDS = 500;

export async function bulkNotify(_prev: BulkNotifyState, formData: FormData): Promise<BulkNotifyState> {
  const { profile } = await requireCaller();
  if (profile.role === "member") return { status: "error", message: "You cannot send messages." };

  const body = String(formData.get("message") ?? "").trim();
  if (body.length < 2) return { status: "error", message: "Type a short message to send." };
  if (body.length > 500) return { status: "error", message: "Keep the message under 500 characters." };

  const ids = z
    .array(z.string().uuid())
    .max(MAX_IDS)
    .safeParse(String(formData.get("ids") ?? "").split(",").filter(Boolean));
  if (!ids.success || ids.data.length === 0) return { status: "error", message: "Select at least one voter." };

  const supabase = await createClient();

  // Fail closed on a suspended partner (the /app suspension wall is a layout, which
  // a server action bypasses), and on an inactive caller. Same guard as the export
  // route handler.
  if (profile.status !== "active") return { status: "error", message: "Your account is not active." };
  if (profile.partner_id) {
    const { data: partner, error: partnerErr } = await supabase
      .from("partners")
      .select("status")
      .eq("id", profile.partner_id)
      .maybeSingle();
    if (partnerErr || partner?.status !== "active") {
      return { status: "error", message: "Your organisation is suspended." };
    }
  }

  // RLS scopes this read: only voters the caller may see come back, and of those
  // only the ones with a login can receive an in-app notification.
  const { data: visible, error } = await supabase
    .from("members")
    .select("id, user_id")
    .in("id", ids.data)
    .neq("status", "deleted");
  if (error) return { status: "error", message: "Could not send the message. Please try again." };

  const recipientUserIds = (visible ?? []).map((m) => m.user_id).filter((v): v is string => !!v);
  const skipped = ids.data.length - recipientUserIds.length;

  if (recipientUserIds.length === 0) {
    return {
      status: "error",
      message:
        skipped > 0
          ? "None of the selected voters have a login yet, so there is no one to notify."
          : "No eligible voters were selected.",
    };
  }

  let sent = 0;
  try {
    sent = await notify(recipientUserIds, {
      type: "announcement",
      title: "A message from your team",
      body,
      createdBy: profile.id,
    });
  } catch {
    return { status: "error", message: "Could not send the message. Please try again." };
  }

  await logActivityAs(profile.id, {
    action: "announcement.sent",
    summary: `Sent a message to ${sent} voter${sent === 1 ? "" : "s"}`,
    subjectType: "roster",
    subjectId: null,
    stateId: profile.state_id ?? null,
  });

  return {
    status: "success",
    message: `Message sent to ${sent} voter${sent === 1 ? "" : "s"}${skipped > 0 ? ` · ${skipped} skipped (no login)` : ""}.`,
  };
}
