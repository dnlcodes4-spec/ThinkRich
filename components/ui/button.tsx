import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant =
  | "primary"
  | "accent"
  | "secondary"
  | "ghost"
  | "destructive"
  | "danger"
  | "link";
type Size = "compact" | "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center rounded-md font-semibold in-data-[surface=dashboard]:font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none";

const variantClasses: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary-hover in-data-[surface=dashboard]:active:bg-navy-950",
  accent: "bg-accent text-accent-foreground hover:bg-accent-hover",
  secondary: "border border-border-strong bg-surface text-foreground hover:bg-selected active:bg-nav-active",
  ghost: "bg-transparent text-primary hover:bg-primary/10",
  // Risky but can be undone. Opens a question first.
  destructive: "border border-border-strong bg-surface text-danger hover:bg-danger-soft active:bg-red-100",
  // Permanent. Only ever inside a pop-up.
  danger: "bg-danger text-white hover:bg-red-800 active:bg-red-900",
  link: "bg-transparent text-primary underline-offset-4 hover:underline",
};

// Switched off reads as grey, not as a faded version of a live button. A button
// that is working keeps its colour, so it does not look refused.
const offClasses =
  "disabled:not-aria-busy:border disabled:not-aria-busy:border-border disabled:not-aria-busy:bg-slate-100 disabled:not-aria-busy:text-slate-500";

// In the dashboard md is 48px on a phone and 40px on a computer; anything touched
// with a finger keeps at least 44px, whatever the screen width.
// Elsewhere md is the 44px touch-target default. sm only shrinks at `lg`, where the dense
// tables are; below that it keeps the full target, because it is tapped by thumb.
// link opts out of min-height/padding.
const sizeClasses: Record<Size, string> = {
  // Full height, tight width: for a button that shares a phone-width row.
  compact: "min-h-11 min-w-20 shrink-0 px-2 text-sm gap-1.5",
  sm: "min-h-11 gap-2 px-4 text-sm lg:min-h-9 lg:px-3 in-data-[surface=dashboard]:lg:pointer-fine:min-h-8",
  md: "min-h-11 gap-2 px-4 text-sm in-data-[surface=dashboard]:max-sm:min-h-12 in-data-[surface=dashboard]:max-sm:text-base in-data-[surface=dashboard]:lg:pointer-fine:min-h-10",
  lg: "min-h-12 gap-2 px-5 text-base",
};

/** The button look for elements that cannot be a <Button>, such as a <Link>. */
export function buttonClasses({
  variant = "primary",
  size = "md",
  className,
}: { variant?: Variant; size?: Size; className?: string } = {}) {
  return cn(
    base,
    variantClasses[variant],
    variant === "link" || variant === "ghost" ? "disabled:opacity-50" : offClasses,
    variant === "link" ? "min-h-0 gap-2 px-0" : sizeClasses[size],
    className,
  );
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
};

function Spinner() {
  return (
    <svg
      className="size-4 motion-safe:animate-spin"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  type = "button",
  disabled,
  className,
  children,
  ref,
  ...props
}: ButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, className })}
      {...props}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}
