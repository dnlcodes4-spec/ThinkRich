"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { callerForAction } from "@/lib/auth/caller";
import { logActivityAs } from "@/lib/activity";
import { openStateFor } from "@/lib/states";
import {
  CHANGEABLE_ROLES,
  LEVEL_LABEL,
  missingLevels,
  PLACE,
  ROLE_LEVEL,
  ROLE_RANK,
  scopeColumnsToClear,
  type Role,
  type ScopeColumn,
} from "@/app/app/admin/new-account/tiers";
import { stillHolds } from "@/lib/still-holds";
import { aRole, roleLabel } from "@/lib/terms";

// Promotion and demotion (T-046 / T-049, CR-0009 §3.3, ADR-0015).
//
// NO SERVICE ROLE HERE, deliberately. A promotion path is a privilege-escalation
// path, and routing it through a client that bypasses RLS would mean the only
// thing between a member and a leader role is an `if` in TypeScript. Everything
// below runs under the CALLER's own credentials, so `profiles_update` is the
// actual authorization boundary (ADR-0005).
//
// That policy already encodes exactly what the client described as "the admin
// above the intended person": it checks rank on BOTH the old and the new row, so
// an admin may move someone between levels that are both strictly below their
// own, and can neither promote anyone to their own rank nor touch a peer.
//
// This became possible only once member profiles carried scope (migration 0026).
// Before that, `profile_in_scope` saw four nulls and refused every admin.

export type RoleChangeState = {
  status: "idle" | "success" | "error";
  message?: string;
  /** Under the box it is about: new_role, or a place such as ward_id. */
  fieldErrors?: Partial<Record<"new_role" | ScopeColumn, string>>;
};

const fix = (field: "new_role" | ScopeColumn, message: string): RoleChangeState => ({
  status: "error",
  message,
  fieldErrors: { [field]: message },
});

const schema = z.object({
  profile_id: z.string().uuid(),
  new_role: z.enum(CHANGEABLE_ROLES),
});

export async function changeRole(
  _prev: RoleChangeState,
  formData: FormData,
): Promise<RoleChangeState> {
  // A failed lookup is an error, never a role (see lib/auth/caller.ts).
  const caller = await callerForAction();
  if (!caller.ok) return { status: "error", message: caller.message };
  const { user, profile: me } = caller;
  const supabase = await createClient();

  const parsed = schema.safeParse({
    profile_id: formData.get("profile_id"),
    new_role: formData.get("new_role"),
  });
  if (!parsed.success) return fix("new_role", "Choose a role first.");
  const { profile_id, new_role } = parsed.data;

  if (profile_id === user.id) {
    return { status: "error", message: "You cannot change your own role." };
  }

  // Mirror of the policy, so the user gets a sentence instead of a silent no-op.
  // The database refuses this independently; this is not the control.
  if (ROLE_RANK[new_role as Role] <= ROLE_RANK[me.role as Role]) {
    return { status: "error", message: "You can only assign roles below your own." };
  }

  // RLS scopes this read: seeing them IS the scope check.
  const { data: target, error: lookup } = await supabase
    .from("profiles")
    .select("id, full_name, role, status, state_id, lga_id, ward_id, polling_unit_id")
    .eq("id", profile_id)
    .maybeSingle();
  if (lookup) {
    console.error(`[role] lookup failed: ${lookup.code}`);
    return { status: "error", message: "Could not check this person. Nothing was changed. Try again." };
  }
  if (!target) return { status: "error", message: "That person is not in your area." };
  if (target.role === new_role) return fix("new_role", "They already hold that role.");
  const name = target.full_name ?? "This person";

  // A leadership profile must carry a VIN (migration 0024), and a member profile
  // never does: theirs lives on the `members` row, because duplicating it would
  // mean two places to keep in step. So promotion has to carry it across.
  //
  // It is the same person and the same card, and `voter_ids` is a shared table
  // (ADR-0015), so both rows legitimately point at one entry. Without this the
  // promotion fails on `profiles_vin_required`, which is exactly how the RLS test
  // caught it.
  // Someone paused is invisible to Team once they are a member, and only Team can
  // unpause an account.
  if (new_role === "member" && target.status !== "active") {
    return fix("new_role", `Reactivate ${name} first. A paused account cannot become a Member.`);
  }

  const patch: { role: typeof new_role; vin_id?: string } & Partial<Record<ScopeColumn, string | null>> = {
    role: new_role,
  };
  if (target.role === "member" || new_role === "member") {
    const { data: own, error: ownError } = await supabase
      .from("members")
      .select("vin_id, state_id, lga_id, ward_id, polling_unit_id")
      .eq("user_id", profile_id)
      .maybeSingle();
    if (ownError) {
      console.error(`[role] membership lookup failed: ${ownError.code}`);
      return { status: "error", message: "Could not check their membership. Nothing was changed. Try again." };
    }
    if (new_role === "member") {
      // A member is someone with a membership. Staff may never have filled theirs in.
      if (!own) return fix("new_role", "No membership of theirs was found in your area, so they cannot become a Member here.");
      // A member cannot be anyone's registrar, not even their own: deleting that
      // membership later would fail (registered_by is ON DELETE RESTRICT). Their
      // area is inside the caller's, so the caller can see those voters.
      const held = await supabase
        .from("members")
        .select("id", { count: "exact", head: true })
        .eq("registered_by", profile_id);
      if (held.error || held.count === null) {
        console.error(`[role] voter count failed: ${held.error?.code}`);
        return { status: "error", message: "Could not check whether they still have voters. Nothing was changed. Try again." };
      }
      if (held.count > 0) return { status: "error", message: await stillHolds(supabase, profile_id, name, held.count, "member") };
      patch.state_id = own.state_id;
      patch.lga_id = own.lga_id;
      patch.ward_id = own.ward_id;
      patch.polling_unit_id = own.polling_unit_id;
    } else if (!own?.vin_id) {
      return {
        status: "error",
        message: "This person has no voter's card number on record. Add one before promoting them.",
      };
    } else {
      patch.vin_id = own.vin_id;
    }
  }

  // A role further down needs a fuller area than they may have: an LGA
  // Coordinator who becomes a leader needs a ward and a polling unit. Only the
  // missing levels are read from the form. What is already on their record is
  // never replaced, and each place must sit inside the one above it. The
  // database checks both again (profiles_geography, profiles_update).
  const path = { state_id: target.state_id, lga_id: target.lga_id, ward_id: target.ward_id, polling_unit_id: target.polling_unit_id };
  for (const level of missingLevels(new_role, target)) {
    const { column, table, above } = PLACE[level];
    const label = level === "lga" ? "LGA" : LEVEL_LABEL[level].toLowerCase();
    const id = z.string().uuid().safeParse(formData.get(column));
    if (!id.success) return fix(column, `Choose ${level === "lga" ? "an" : "a"} ${label}.`);
    let place = supabase.from(table).select("id").eq("id", id.data);
    if (above) place = place.eq(above as never, path[above] as never);
    const { data: found, error: placeError } = await place.maybeSingle();
    if (placeError) {
      console.error(`[role] ${table} lookup failed: ${placeError.code}`);
      return { status: "error", message: `Could not check that ${label}. Nothing was changed. Try again.` };
    }
    if (!found) return fix(column, `That ${label} is not in their area. Choose another.`);
    path[column] = id.data;
    patch[column] = id.data;
  }

  // The new role may sit at a shallower geo level than the one it's replacing
  // (e.g. ward_admin -> lg_admin): null every column deeper than it allows, or
  // the leftover value trips `profiles_scope_matches_role` below.
  for (const column of scopeColumnsToClear(ROLE_LEVEL[new_role as Role])) {
    patch[column] = null;
  }

  const { data: changed, error } = await supabase
    .from("profiles")
    .update(patch)
    .eq("id", profile_id)
    .select("id");

  if (error) {
    const m = error.message.toLowerCase();
    // The trigger from migration 0028: a leader still holding members.
    if (m.includes("still hold")) {
      const held = Number(error.message.match(/\d+/)?.[0] ?? 0);
      return { status: "error", message: await stillHolds(supabase, profile_id, name, held, "role") };
    }
    if (m.includes("vin_required")) {
      return {
        status: "error",
        message: `${name} has no voter's card number (VIN) on record. They are asked for it when they sign in. Change their role after that.`,
      };
    }
    console.error(`[role] change refused: ${error.code}`);
    return { status: "error", message: "That change was refused. Check your permissions and try again." };
  }
  // The policy refuses by changing nothing, without an error.
  if (!changed?.length) {
    return { status: "error", message: "That change was refused: this person is not yours to change." };
  }

  const direction = ROLE_RANK[new_role as Role] < ROLE_RANK[target.role as Role] ? "Promoted" : "Changed";
  await logActivityAs(user.id, {
    action: direction === "Promoted" ? "account.promoted" : "account.role_changed",
    summary: `${direction} ${name} from ${roleLabel(target.role as Role)} to ${roleLabel(new_role as Role)}`,
    subjectType: "account",
    subjectId: profile_id,
  });

  // Appointing a State Coordinator opens that state, exactly as creating one from
  // scratch does (new-account/actions.ts). Without this, a state promoted into a
  // coordinator stayed shut and no member could be registered there.
  //
  // The service role appears here only for this consequence write: `states` is
  // reference data with no write policy by design. The escalation itself stayed
  // under the caller's own credentials above, which is the point of this file.
  // Best effort, like the log: the role change has already succeeded.
  // A paused person does not open it: reactivating them will.
  if (new_role === "state_admin" && path.state_id && target.status === "active") {
    await openStateFor(user.id, path.state_id);
  }

  revalidatePath("/app/admin/team");
  revalidatePath("/app/members");
  // The voter record now offers promotion too, and shows the role it holds.
  revalidatePath("/app/members/[id]", "page");
  return {
    status: "success",
    message: `${name} is now ${aRole(new_role)}.`,
  };
}
