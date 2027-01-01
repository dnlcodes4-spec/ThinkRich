"use server";

import { openStateFor } from "@/lib/states";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { callerForAction } from "@/lib/auth/caller";
import { createAdminClient } from "@/lib/supabase/admin";
import { manageableRoles, type Role } from "@/app/app/admin/new-account/tiers";
import { logActivityAs } from "@/lib/activity";
import { counted } from "@/lib/home";
import { notify } from "@/lib/notify";
import { placeLine } from "@/lib/person-search";

export type TeamResult = { ok: true } | { ok: false; message: string };
const no = (message: string) => ({ ok: false as const, message });

// Who the caller is, and the person they are acting on. Authorization is checked
// here because the writes below need the service role: the person must be visible
// under RLS (the scope check) and hold a role the caller manages, the same rule
// as provisioning and the one the database enforces.
async function teammate(formData: FormData) {
  const caller = await callerForAction();
  if (!caller.ok) return no(caller.message);
  const { user, profile: me } = caller;

  const id = z.string().uuid().safeParse(formData.get("profile_id"));
  if (!id.success) return no("That account could not be found.");
  if (id.data === user.id) return no("You cannot do this to your own account.");

  const supabase = await createClient();
  const { data: target, error } = await supabase
    .from("profiles")
    .select("id, role, full_name, state_id, lga_id, partner_id, status")
    .eq("id", id.data)
    .maybeSingle();
  if (error) {
    console.error(`[team] lookup failed: ${error.code}`);
    return no("Could not check this account. Nothing was changed. Try again.");
  }
  if (!target || !manageableRoles(me.role as Role).includes(target.role)) {
    return no("That account is no longer in your team. Reload the page.");
  }
  return { ok: true as const, me: user.id, caller: me, target, name: target.full_name ?? "This person" };
}

// Pause or reactivate someone. Pausing bans the login AND marks the profile, so
// they can no longer sign in. Both must happen: if the second fails, the first is
// undone, and the caller is told.
export async function setAdminStatus(formData: FormData): Promise<TeamResult> {
  const found = await teammate(formData);
  if (!found.ok) return found;
  const { me, target, name } = found;
  const active = formData.get("active") === "true";
  const failed = no(`Could not ${active ? "reactivate" : "pause"} ${name}. Nothing was changed. Try again.`);

  const admin = createAdminClient();
  const login = (on: boolean) =>
    admin.auth.admin.updateUserById(target.id, { ban_duration: on ? "none" : "876000h" });

  const banned = await login(active);
  if (banned.error) {
    console.error(`[team] login switch failed: ${banned.error.code}`);
    return failed;
  }
  const { error } = await admin
    .from("profiles")
    .update({ status: active ? "active" : "inactive" })
    .eq("id", target.id);
  if (error) {
    console.error(`[team] status update failed: ${error.code}`);
    // Back to what it was, which a stale list may not have shown.
    const undone = await login(target.status === "active");
    if (undone.error) {
      console.error(`[team] undoing the login switch failed: ${undone.error.code}`);
      return no(`This only half worked for ${name}: their sign-in may not match the list. Try again in a moment.`);
    }
    // Active staff must have a voter's card number (0024). Some old accounts do not.
    if (error.message.includes("profiles_vin_required")) {
      return no(`${name} has no voter's card number (VIN) on record, so their account cannot be reactivated.`);
    }
    return failed;
  }

  await logActivityAs(me, {
    action: active ? "account.reactivated" : "account.deactivated",
    summary: `${active ? "Reactivated" : "Paused"} the account of ${target.full_name ?? "someone"}`,
    subjectType: "profile",
    subjectId: target.id,
  });

  // Pausing the last state admin closed their state in the database (0031).
  // Reactivating them reopens it, unless an admin closed it by hand (0061).
  if (active && target.role === "state_admin" && target.state_id) {
    await openStateFor(me, target.state_id);
  }

  revalidatePath("/app/admin/team");
  return { ok: true };
}

/** Someone who can take over the voters of an account that is being deleted. */
export type Keeper = { id: string; name: string; place?: string; self: boolean };
export type DeleteCheck =
  | {
      ok: true;
      /** Voters they look after, paused ones included. Not their own membership. */
      voters: number;
      /** The same, with voters removed earlier. */
      others: number;
      /** Every membership registered under them, their own included. */
      held: number;
      keepers: Keeper[];
      /** There were too many leaders to list. */
      more: boolean;
      /** Some live where the caller cannot see, so no leader may be given them (0072). */
      outside?: boolean;
    }
  | { ok: false; message: string };

const KEEPERS = 200;

/** What stands in the way of deleting this account, or null when it could not be read. */
async function holding(id: string) {
  const admin = createAdminClient();
  const under = () => admin.from("members").select("id", { count: "exact", head: true }).eq("registered_by", id);
  const results = await Promise.all([
    under(),
    under().eq("user_id", id),
    under().neq("status", "deleted").or(`user_id.is.null,user_id.neq.${id}`),
    // These two records keep the person's name, and the database holds on to them.
    admin.from("partners").select("id", { count: "exact", head: true }).eq("created_by", id),
    admin.from("partnership_requests").select("id", { count: "exact", head: true }).eq("handled_by", id),
  ]);
  const failed = results.find((r) => r.error || r.count === null);
  if (failed) {
    console.error(`[team] what they hold could not be counted: ${failed.error?.code}`);
    return null;
  }
  const [held, own, voters, partners, requests] = results.map((r) => r.count!);
  return { held, others: held - own, voters, kept: partners + requests > 0 };
}
const unread = no("Could not check whether they still have voters. Nothing was deleted. Try again.");
const keptFor = (name: string) =>
  no(
    `${name} set up or reviewed a partner organisation, and that record has to keep their name, so their account cannot be deleted. Pausing it stops them signing in.`,
  );

/**
 * Asked before the pop-up: do they still have voters, and who could take them?
 * The list is a help. hand_over_voters (0072) decides who may really take them.
 */
export async function beforeDelete(formData: FormData): Promise<DeleteCheck> {
  const found = await teammate(formData);
  if (!found.ok) return found;
  const { me, caller, target, name } = found;

  const has = await holding(target.id);
  if (!has) return unread;
  if (has.kept) return keptFor(name);
  const { held, others, voters } = has;
  if (held === 0) return { ok: true, held, others, voters, keepers: [], more: false };

  // Voters never cross from one organisation to another.
  const keepers: Keeper[] =
    caller.partner_id === target.partner_id ? [{ id: me, name: caller.full_name ?? "No name", self: true }] : [];
  const supabase = await createClient();

  // A leader sees everyone registered under them, wherever they live. So when some
  // of these are outside the caller's own area, only the caller can take them.
  const [all, seen] = await Promise.all([
    createAdminClient()
      .from("members")
      .select("id", { count: "exact", head: true })
      .eq("registered_by", target.id)
      .filter("partner_id", target.partner_id ? "eq" : "is", target.partner_id),
    supabase.from("members").select("id", { count: "exact", head: true }).eq("registered_by", target.id),
  ]);
  if (all.error || seen.error || all.count === null || seen.count === null) {
    console.error(`[team] voters outside the area could not be counted: ${(all.error ?? seen.error)?.code}`);
    return unread;
  }
  if (all.count > seen.count) return { ok: true, held, others, voters, keepers, more: false, outside: true };

  let query = supabase
    .from("profiles")
    .select("id, full_name, polling_units(name), lgas(name)")
    .eq("status", "active")
    .neq("id", target.id)
    .neq("id", me);
  // A partner's admin can take them too: a small partner may have no other leader.
  query = target.partner_id
    ? query.eq("partner_id", target.partner_id).in("role", ["leader", "partner_admin"])
    : query.is("partner_id", null).eq("role", "leader");
  if (target.lga_id) query = query.or(`lga_id.eq.${target.lga_id},role.eq.partner_admin`);
  else if (target.state_id) query = query.eq("state_id", target.state_id);
  const { data, error } = await query.order("full_name").order("id").limit(KEEPERS + 1);
  if (error) {
    console.error(`[team] people who can take the voters failed: ${error.code}`);
    return no("Could not load who can take their voters. Nothing was deleted. Try again.");
  }
  for (const p of data.slice(0, KEEPERS)) {
    keepers.push({
      id: p.id,
      name: p.full_name ?? "No name",
      place: placeLine(p.polling_units?.name, p.lgas?.name) || undefined,
      self: false,
    });
  }
  return { ok: true, held, others, voters, keepers, more: data.length > KEEPERS };
}

// Permanently delete someone's account. Pausing is the norm; this is the
// irreversible door: the check above, then a typed confirmation of the person's
// name. Voters are never orphaned (members.registered_by is ON DELETE RESTRICT),
// so anything registered under them is handed to the person the caller chose
// first. Deleting the auth user cascades to their profile.
export async function deleteAdminAccount(formData: FormData): Promise<TeamResult> {
  const found = await teammate(formData);
  if (!found.ok) return found;
  const { me, caller, target, name } = found;

  // Typed confirmation: the name must match exactly (case and spacing forgiven).
  const typed = String(formData.get("confirm_name") ?? "").trim().toLowerCase();
  if (!typed || typed !== (target.full_name ?? "").trim().toLowerCase()) {
    return no("The name you typed does not match. Nothing was deleted.");
  }

  const has = await holding(target.id);
  if (!has) return unread;
  // Before anything moves, or the voters would move for nothing.
  if (has.kept) return keptFor(name);

  let moved: string | undefined;
  if (has.held > 0) {
    const keeper = z.string().uuid().safeParse(formData.get("keeper"));
    if (!keeper.success) {
      return no(`${name} has voters now. Nothing was deleted. Close this and start again to choose who gets them.`);
    }
    const supabase = await createClient();
    const to =
      keeper.data === me
        ? "you"
        : ((await supabase.from("profiles").select("full_name").eq("id", keeper.data).maybeSingle()).data?.full_name ??
          "the person you chose");
    // As the caller, not the service role: the function checks their role, their
    // area and the person receiving the voters (ADR-0020).
    const { data: n, error } = await supabase.rpc("hand_over_voters", { p_from: target.id, p_to: keeper.data });
    if (error) {
      console.error(`[team] hand-over failed: ${error.code}`);
      if (error.code === "P0002") {
        return no("The person you chose can no longer take these voters. Nothing was deleted. Close this and choose someone else.");
      }
      // Some old records have no voter's card number, and the database refuses any
      // change to them until they do (members_vin_required, 0024).
      if (error.code === "23514") {
        return no(`One of ${name}'s voters has no voter's card number (VIN) on record. Add it first. Nothing was deleted.`);
      }
      if (error.code === "42501") return no("You cannot move this person's voters. Nothing was deleted.");
      return no("Could not move their voters. Nothing was deleted. Try again.");
    }
    moved = to;
    await logActivityAs(me, {
      action: "member.moved",
      summary: `Moved ${counted(n ?? has.held, "membership", "memberships")} from ${name} to ${keeper.data === me ? (caller.full_name ?? "themselves") : to}`,
      subjectType: "profile",
      subjectId: keeper.data,
    });
    if (keeper.data !== me && has.voters > 0) {
      // They have already moved, so a message that fails is logged, never thrown.
      await notify([keeper.data], {
        type: "voters_moved",
        title: `You now look after ${counted(has.voters, "more voter", "more voters")}`,
        body: `${has.voters === 1 ? "This voter was" : "These voters were"} registered under ${name}.`,
        link: "/app/members",
        createdBy: me,
      }).catch((e) => console.error(`[team] keeper not notified: ${e instanceof Error ? e.message : e}`));
    }
    revalidatePath("/app/members");
  }

  const { error } = await createAdminClient().auth.admin.deleteUser(target.id);
  if (error) {
    console.error(`[team] delete failed: ${error.code}`);
    return no(
      moved
        ? `The voters moved to ${moved}, but ${name}'s account could not be deleted. Try again.`
        : `Could not delete ${name}'s account. Try again.`,
    );
  }

  // Logged after the fact: actor_id survives, but the subject no longer exists,
  // which is exactly why the log carries names rather than only foreign keys.
  await logActivityAs(me, {
    action: "account.deleted",
    summary: `Permanently deleted the account of ${target.full_name ?? "someone"}`,
    subjectType: "profile",
    subjectId: null,
  });

  revalidatePath("/app/admin/team");
  return { ok: true };
}
