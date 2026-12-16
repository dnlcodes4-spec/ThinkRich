"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { zodFail } from "@/lib/action-state";
import { createClient } from "@/lib/supabase/server";
import { callerForAction, getCaller } from "@/lib/auth/caller";
import { notify } from "@/lib/notify";
import { logActivityAs } from "@/lib/activity";

export type AnnounceState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
};

const schema = z.object({
  title: z.string().trim().min(3, "Enter a short headline.").max(120, "Keep the headline under 120 characters."),
  body: z.string().trim().max(1000, "Keep the message under 1000 characters.").optional(),
});

// A leader/admin broadcasts to the members in their scope. Recipients are resolved
// through the sender's RLS-scoped view of members (so scope needs no app logic);
// the fan-out insert uses the service role.
export async function sendAnnouncement(_prev: AnnounceState, formData: FormData): Promise<AnnounceState> {
  // A failed lookup is an error, never a role (see lib/auth/caller.ts).
  const caller = await callerForAction();
  if (!caller.ok) return { status: "error", message: caller.message };
  const { user, profile: me } = caller;
  if (me.role === "member") return { status: "error", message: "You cannot send announcements." };
  const supabase = await createClient();

  const parsed = schema.safeParse({ title: formData.get("title"), body: formData.get("body") || undefined });
  if (!parsed.success) {
    return zodFail(parsed.error);
  }

  const { data: members } = await supabase
    .from("members")
    .select("user_id")
    .not("user_id", "is", null)
    .neq("status", "deleted");
  const ids = (members ?? []).map((m) => m.user_id).filter((v): v is string => !!v);
  if (ids.length === 0) {
    return { status: "error", message: "No members with a login in your scope yet." };
  }

  const sent = await notify(ids, {
    type: "announcement",
    title: parsed.data.title,
    body: parsed.data.body ?? null,
    createdBy: user.id,
  });
  await logActivityAs(user.id, {
    action: "announcement.sent",
    summary: `Sent an announcement "${parsed.data.title}" to ${sent} ${sent === 1 ? "person" : "people"}`,
    subjectType: "announcement",
  });
  revalidatePath("/app/notifications");
  revalidatePath("/app");
  return { status: "success", message: `Sent to ${sent} member${sent === 1 ? "" : "s"}.` };
}

export async function markRead(formData: FormData): Promise<void> {
  // Only the session is needed (the update is keyed to the caller's own id).
  const caller = await getCaller();
  if (caller.status === "signed_out" || caller.status === "error") return;
  const { user } = caller;
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  // RLS limits the update to the caller's own rows and to read_at (0062).
  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("read_at", null);
  revalidatePath("/app/notifications");
  revalidatePath("/app");
}

export async function markAllRead(): Promise<void> {
  // Only the session is needed (the update is keyed to the caller's own id).
  const caller = await getCaller();
  if (caller.status === "signed_out" || caller.status === "error") return;
  const { user } = caller;
  // RLS limits the update to the caller's own rows and to read_at (0062).
  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("read_at", null);
  revalidatePath("/app/notifications");
  revalidatePath("/app");
}

export type ReminderState = { status: "idle" | "success" | "error"; message?: string };

// N1 voting reminder: a leader/admin nudges the members in their scope to check
// their candidates, personalised by LGA where a chairman candidate is set. This
// is the MANUAL trigger; a scheduled variant would call the same logic from an
// edge function on a pg_cron schedule.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState signature; neither arg is needed
export async function sendVotingReminder(_prev: ReminderState, _formData: FormData): Promise<ReminderState> {
  // A failed lookup is an error, never a role (see lib/auth/caller.ts).
  const caller = await callerForAction();
  if (!caller.ok) return { status: "error", message: caller.message };
  const { user, profile: me } = caller;
  if (me.role === "member") return { status: "error", message: "You cannot send reminders." };
  const supabase = await createClient();

  // In-scope members with a login, grouped by LGA (RLS scopes the read).
  const { data: members } = await supabase
    .from("members")
    .select("user_id, lga_id")
    .not("user_id", "is", null)
    .neq("status", "deleted");
  const byLga = new Map<string, string[]>();
  for (const m of members ?? []) {
    if (!m.user_id) continue;
    const arr = byLga.get(m.lga_id) ?? [];
    arr.push(m.user_id);
    byLga.set(m.lga_id, arr);
  }
  if (byLga.size === 0) return { status: "error", message: "No members with a login in your scope yet." };

  // Published LG Chairman candidacies for the members' LGAs. This used to read
  // `candidates`, which 0016 dropped in favour of `candidacies`, so the query
  // had failed silently since and every reminder fell back to the generic
  // title. Typing the Supabase client (review F7) is what surfaced it.
  // Published only: a reminder must never name a candidate before they are
  // public, even when the sender can see the draft.
  const { data: cands } = await supabase
    .from("candidacies")
    .select("lga_id, full_name, office_types!inner(key)")
    .eq("office_types.key", "lg_chairman")
    .eq("is_published", true)
    .in("lga_id", [...byLga.keys()]);
  const candByLga = new Map(
    (cands ?? []).filter((c) => c.lga_id).map((c) => [c.lga_id as string, c.full_name]),
  );

  let total = 0;
  for (const [lgaId, ids] of byLga) {
    const cand = candByLga.get(lgaId);
    const title = cand
      ? `Voting reminder: your LGA chairman candidate is ${cand}`
      : "Voting reminder: see who to vote for";
    total += await notify(ids, {
      type: "voting_reminder",
      title,
      body: "Tap to see all your candidates.",
      link: "/app/vote",
      createdBy: user.id,
    });
  }

  await logActivityAs(user.id, {
    action: "announcement.sent",
    summary: `Sent a voting reminder to ${total} ${total === 1 ? "person" : "people"}`,
    subjectType: "announcement",
  });
  revalidatePath("/app/notifications");
  return { status: "success", message: `Reminder sent to ${total} member${total === 1 ? "" : "s"}.` };
}
