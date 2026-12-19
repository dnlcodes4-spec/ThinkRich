import type { Metadata } from "next";
import Link from "next/link";
import { requireCaller } from "@/lib/auth/caller";
import { tryCreateAdminClient } from "@/lib/supabase/admin";
import { NotConfigured } from "@/components/ui/not-configured";
import { isNationalTier } from "@/lib/terms";
import { setStateActive } from "./actions";
import { Button } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";

export const metadata: Metadata = {
  title: "States",
  robots: { index: false, follow: false },
};

// National-admin only: activate/deactivate states, with per-state context (LGAs,
// state admins, active members). A state is inactive until it has a state admin,
// and goes inactive again when it loses its last one (migration 0031). Activating
// one here with no coordinator yet is allowed and sticks: the database only ever
// closes a state, it never opens one.
export default async function StatesPage() {
  const { profile: me } = await requireCaller();

  if (!isNationalTier(me.role)) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-6 py-16">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">States</h1>
        <p className="text-sm text-muted">This area is for the national admin.</p>
        <Link href="/app" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline lg:min-h-0">
          Back to your area
        </Link>
      </main>
    );
  }

  const admin = tryCreateAdminClient();
  if (!admin) return <NotConfigured title="States" />;

  const [statesRes, lgasRes, adminsRes, membersRes] = await Promise.all([
    admin.from("states").select("id, name, code, is_active").order("name"),
    admin.from("lgas").select("state_id"),
    admin.from("profiles").select("state_id").eq("role", "state_admin"),
    admin.from("members").select("state_id").neq("status", "deleted"),
  ]);

  const tally = (rows: { state_id: string | null }[] | null) => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) if (r.state_id) m.set(r.state_id, (m.get(r.state_id) ?? 0) + 1);
    return m;
  };
  const lgaBy = tally(lgasRes.data);
  const adminBy = tally(adminsRes.data);
  const memberBy = tally(membersRes.data);

  const states = statesRes.data ?? [];
  const activeCount = states.filter((s) => s.is_active).length;

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-12">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">States</h1>
      <p className="mt-1 text-sm text-muted">
        {activeCount} of {states.length} active. Active means open for member registration. A state
        opens when it gets a State Coordinator, and closes on its own when it no longer has one.
      </p>

      {/* The table hid its Activate button off the right edge of a phone. */}
      <ul className="mt-8 flex flex-col gap-3 lg:hidden">
        {states.map((s) => {
          const admins = adminBy.get(s.id) ?? 0;
          return (
            <li key={s.id} className="rounded-card border border-border bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-foreground">
                  {s.name} <span className="font-mono text-xs font-normal text-muted">{s.code}</span>
                </p>
                <StatePill active={s.is_active} />
              </div>
              <p className="mt-1 text-sm text-muted">
                Admins: {admins} · LGAs: {lgaBy.get(s.id) ?? 0} · Voters: {memberBy.get(s.id) ?? 0}
              </p>
              <div className="mt-3">
                <StateToggle id={s.id} active={s.is_active} admins={admins} />
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-8 hidden overflow-x-auto lg:block">
        <table className="w-full min-w-[40rem] border-collapse text-sm">
          <caption className="sr-only">States and activation</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-3 py-2 font-semibold">State</th>
              <th className="px-3 py-2 font-semibold">Status</th>
              <th className="px-3 py-2 text-right font-semibold">Admins</th>
              <th className="px-3 py-2 text-right font-semibold">LGAs</th>
              <th className="px-3 py-2 text-right font-semibold">Voters</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {states.map((s) => {
              const admins = adminBy.get(s.id) ?? 0;
              return (
                <tr key={s.id} className="border-b border-border">
                  <td className="px-3 py-3">
                    <span className="font-medium text-foreground">{s.name}</span>{" "}
                    <span className="font-mono text-xs text-muted">{s.code}</span>
                  </td>
                  <td className="px-3 py-3">
                    <StatePill active={s.is_active} />
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-foreground">{admins}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-muted">{lgaBy.get(s.id) ?? 0}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-foreground">{memberBy.get(s.id) ?? 0}</td>
                  <td className="px-3 py-3 text-right">
                    <StateToggle id={s.id} active={s.is_active} admins={admins} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}

function StatePill({ active }: { active: boolean }) {
  return active ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success-soft px-2.5 py-1 text-xs font-bold text-success">
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" /> Active
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-2.5 py-1 text-xs font-bold text-muted">
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" /> Inactive
    </span>
  );
}

function StateToggle({ id, active, admins }: { id: string; active: boolean; admins: number }) {
  return (
    <form action={setStateActive}>
      <input type="hidden" name="state_id" value={id} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      {active ? (
        <ConfirmSubmit
          label="Deactivate"
          question="Deactivate? No one can be registered there until it is active again."
          confirmLabel="Yes, deactivate"
        />
      ) : (
        <Button type="submit" size="sm" title={admins === 0 ? "No state admin assigned yet" : undefined}>
          Activate
        </Button>
      )}
    </form>
  );
}
