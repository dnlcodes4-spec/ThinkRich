import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getCaller } from "@/lib/auth/caller";
import type { PartnerKind } from "@/lib/partners";

// The caller's partner organisation, looked up once per request and shared by
// the shell, the More page and person search.
//
// Only partner STAFF are looked up: `kind` drives a partner_admin's menu, and the
// suspension wall is for staff (members keep their login and card when their
// partner is deactivated, CR-0026). A partner member pays no query.
//
// A failed or empty read is "unknown", never "active": the shell hides the menu
// (fail closed) without claiming the organisation is suspended. Writes are
// blocked in the database either way (block_inactive_partner_write).
export type CallerPartner =
  | { state: "none" }
  | { state: "unknown" }
  | { state: "suspended"; kind: PartnerKind }
  | { state: "active"; kind: PartnerKind };

export const getCallerPartner = cache(async (): Promise<CallerPartner> => {
  const caller = await getCaller();
  if (caller.status !== "ok") return { state: "none" };
  const { partner_id, role } = caller.profile;
  if (!partner_id || role === "member") return { state: "none" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("partners")
    .select("kind, status")
    .eq("id", partner_id)
    .maybeSingle();
  if (error || !data) {
    if (error) console.error(`[partner] read failed: ${error.code}`);
    return { state: "unknown" };
  }
  return { state: data.status === "inactive" ? "suspended" : "active", kind: data.kind };
});
