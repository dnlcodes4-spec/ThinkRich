"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireCaller } from "@/lib/auth/caller";
import { drainErasures } from "@/lib/erasure";
import { normalizeVin } from "@/lib/vin";
import { sanitizeQuery } from "@/lib/admin-list";

// Person lookup + complete erasure (CR-0032, ADR-0021). Lookup is a POST action,
// so a government id (NIN/VIN) or contact detail never travels in a URL. Erasure
// is SUPER ADMIN ONLY and runs the erase_person() RPC, which is the real control
// (the role is re-checked in the database); this layer adds a typed-name
// confirmation and drains the out-of-Postgres deletions afterwards.

export type PersonResult = {
  id: string;
  membership_number: string;
  full_name: string;
  status: string;
  email: string | null;
  phone: string | null;
  has_login: boolean;
};

export type LookupState = { status: "idle" | "error" | "ok"; message?: string; results?: PersonResult[] };

const BY = ["name", "number", "email", "phone", "nin", "vin"] as const;

export async function lookupPeople(_prev: LookupState, formData: FormData): Promise<LookupState> {
  const { profile } = await requireCaller();
  if (profile.role !== "super_admin") return { status: "error", message: "This tool is for the owner (super admin)." };

  const by = String(formData.get("by") ?? "");
  const raw = String(formData.get("q") ?? "").trim();
  if (!(BY as readonly string[]).includes(by)) return { status: "error", message: "Choose what to search by." };
  if (!raw) return { status: "ok", results: [] };

  const supabase = await createClient();
  let query = supabase
    .from("members")
    .select("id, membership_number, full_name, status, email, phone, user_id")
    .order("membership_number")
    .limit(25);

  switch (by) {
    case "name":
      query = query.ilike("full_name", `%${sanitizeQuery(raw)}%`);
      break;
    case "number":
      query = query.ilike("membership_number", `%${sanitizeQuery(raw)}%`);
      break;
    case "email":
      query = query.eq("email", raw.toLowerCase());
      break;
    case "phone":
      query = query.ilike("phone", `%${raw.replace(/[^0-9+]/g, "")}%`);
      break;
    case "nin":
      query = query.eq("nin", raw.replace(/\s/g, ""));
      break;
    case "vin": {
      const vin = normalizeVin(raw);
      if (!vin) return { status: "error", message: "Enter a valid voter's card number (VIN)." };
      query = query.eq("vin_id", vin);
      break;
    }
  }

  const { data, error } = await query;
  if (error) return { status: "error", message: "Could not run the search. Please try again." };
  const results: PersonResult[] = (data ?? []).map((m) => ({
    id: m.id,
    membership_number: m.membership_number,
    full_name: m.full_name,
    status: m.status,
    email: m.email,
    phone: m.phone,
    has_login: !!m.user_id,
  }));
  return { status: "ok", results };
}

export type EraseState = { status: "idle" | "error" | "success"; message?: string };

export async function erasePerson(_prev: EraseState, formData: FormData): Promise<EraseState> {
  const { profile } = await requireCaller();
  // The RPC re-checks this in the database; this is the courtesy guard.
  if (profile.role !== "super_admin") return { status: "error", message: "Only the owner (super admin) may erase a person." };

  const id = z.string().uuid().safeParse(formData.get("member_id"));
  if (!id.success) return { status: "error", message: "Invalid person." };
  const typed = String(formData.get("confirm") ?? "").trim();
  const expected = String(formData.get("expected") ?? "").trim();
  if (!expected || typed !== expected) {
    return { status: "error", message: "The name you typed does not match. Nothing was erased." };
  }

  const supabase = await createClient();
  const { data: name, error } = await supabase.rpc("erase_person", { p_member: id.data });
  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("still holds")) {
      return { status: "error", message: "This person still holds other voters. Reassign them to another leader first, then erase." };
    }
    if (msg.includes("super admin")) {
      return { status: "error", message: "Only the owner (super admin) may erase a person." };
    }
    return { status: "error", message: "Could not erase this person. Please try again." };
  }

  // Finish the Storage photo + Auth login deletion the RPC queued (0070).
  await drainErasures(createAdminClient());

  return {
    status: "success",
    message: `Erased ${name ?? "the person"}. Every record of them was removed. A recovery snapshot is kept for 30 days.`,
  };
}
