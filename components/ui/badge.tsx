import { cn } from "@/lib/cn";

export type Role = "national" | "state" | "lg" | "unit" | "leader" | "member";

const roleLabel: Record<Role, string> = {
  national: "National Admin",
  state: "State Admin",
  lg: "L.G Admin",
  unit: "Unit Coordinator",
  leader: "Leader",
  member: "Member",
};

/** Someone's role. Outlined, so it never competes with a status label. */
export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full border border-border-strong px-2.5 text-xs font-medium text-foreground",
        className,
      )}
    >
      {roleLabel[role]}
    </span>
  );
}
