import { cn } from "@/lib/cn";

export type MemberStatus =
  | "active"
  | "frozen"
  | "deleted"
  | "pending"
  | "approved"
  | "rejected";

type Tone = "good" | "paused" | "waiting" | "bad" | "quiet";

const tones: Record<Tone, string> = {
  good: "text-success bg-success-soft",
  paused: "text-warning bg-warning-soft",
  // Navy, not orange: waiting is normal, nothing is wrong.
  waiting: "text-primary bg-nav-active",
  bad: "text-danger bg-danger-soft",
  quiet: "text-muted bg-slate-100",
};

/** The label itself. Colour is never the only signal: there are always words. */
export function Pill({
  tone,
  children,
  className,
}: {
  tone: Tone;
  children: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold",
        tones[tone],
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {children}
    </span>
  );
}

// One word for each thing, everywhere: members, leaders, partners and requests.
const config: Record<MemberStatus, { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "good" },
  frozen: { label: "Paused", tone: "paused" },
  deleted: { label: "Removed", tone: "quiet" },
  pending: { label: "Waiting", tone: "waiting" },
  approved: { label: "Applied", tone: "good" },
  rejected: { label: "Declined", tone: "bad" },
};

export function StatusPill({ status, className }: { status: MemberStatus; className?: string }) {
  const { label, tone } = config[status];
  return (
    <Pill tone={tone} className={className}>
      {label}
    </Pill>
  );
}

/** For accounts and partners, which are only ever on or paused. */
export function AccountPill({ active }: { active: boolean }) {
  return <StatusPill status={active ? "active" : "frozen"} />;
}
