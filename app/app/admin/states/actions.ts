"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { callerForAction } from "@/lib/auth/caller";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivityAs } from "@/lib/activity";
import { isNationalTier } from "@/lib/terms";

// National admin activates/deactivates a state. `states` is reference data with
// no write RLS policy, so this uses the service role, gated to national admins in
// code. A state opens automatically once it has a state admin; this is the
// override. Closing by hand records closed_by_admin so the next appointment does
// not silently reopen it; opening by hand clears it (0061, review F7 item 4).
export async function setStateActive(formData: FormData): Promise<void> {
  // A failed lookup stops here, the same as a denial: this form has no message.
  const caller = await callerForAction();
  if (!caller.ok) return;
  const { user, profile: me } = caller;
  if (!isNationalTier(me.role)) return;

  const id = z.string().uuid().safeParse(formData.get("state_id"));
  if (!id.success) return;
  const active = formData.get("active") === "true";

  const admin = createAdminClient();
  const { data: updated } = await admin
    .from("states")
    .update({ is_active: active, closed_by_admin: !active })
    .eq("id", id.data)
    .select("id, name")
    .maybeSingle();

  await logActivityAs(user.id, {
    action: active ? "state.activated" : "state.deactivated",
    summary: `${active ? "Activated" : "Deactivated"} ${updated?.name ?? "a state"}`,
    subjectType: "state",
    subjectId: id.data,
    stateId: id.data,
  });

  revalidatePath("/app/admin/states");
}
