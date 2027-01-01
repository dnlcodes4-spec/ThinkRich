import { cn } from "@/lib/cn";
import { FIRST_GOAL } from "@/lib/home";

/** One block for each of the first ten voters. */
export function GoalBar({ count }: { count: number }) {
  return (
    <div role="img" aria-label={`${count} of ${FIRST_GOAL} voters registered`} className="flex gap-1">
      {Array.from({ length: FIRST_GOAL }, (_, i) => (
        <span key={i} className={cn("h-3 flex-1 rounded-xs", i < count ? "bg-primary" : "bg-border")} />
      ))}
    </div>
  );
}
