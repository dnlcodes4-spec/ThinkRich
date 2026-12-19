import { cn } from "@/lib/cn";

/** Filter chip look, for a <Link> or <button>. Full touch target below `lg`. */
export function chipClasses(active: boolean, className?: string) {
  return cn(
    "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-8 lg:px-3 lg:text-xs",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-ring bg-primary/8 text-foreground hover:bg-primary/15",
    className,
  );
}
