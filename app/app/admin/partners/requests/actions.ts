"use server";

import type { Database } from "@/lib/database.types";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { callerForAction } from "@/lib/auth/caller";

// Move a partnership request along its lifecycle. Runs under the CALLER's client,
// so `partnership_requests_super_all` is the real gate; the role read only skips
// a pointless write for anyone else. "onboarded" is set by the onboarding flow,
// not here, so it is not an option.
const schema = z.object({
  id: z.string().uuid(),
  // Every status but "onboarded", which only onboarding sets. `satisfies` makes a
  // renamed enum value a type error here (review F7 item 14).
  status: z.enum(["new", "contacted", "declined"] as const satisfies readonly Exclude<
    Database["public"]["Enums"]["partnership_request_status"],
    "onboarded"
  >[]),
});

export async function setRequestStatus(formData: FormData): Promise<void> {
  // A failed lookup stops here, the same as a denial: this form has no message.
  const caller = await callerForAction();
  if (!caller.ok) return;
  const { user, profile: me } = caller;
  if (me.role !== "super_admin") return;
  const supabase = await createClient();

  const parsed = schema.safeParse({
    id: formData.get("id"),
    status: formData.get("status"),
  });
  if (!parsed.success) return;

  await supabase
    .from("partnership_requests")
    .update({
      status: parsed.data.status,
      handled_by: user.id,
      handled_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id)
    .neq("status", "onboarded"); // never walk back an onboarded request

  revalidatePath("/app/admin/partners/requests");
}
