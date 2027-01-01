import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";

/**
 * The Think-Winners mark, with the name beside it where there is room. Phones
 * show the mark alone. The navy-letter file is for light backgrounds: the "light"
 * one has white letters, which disappear on white.
 */
export function Brand({ markOnly = false, className }: { markOnly?: boolean; className?: string }) {
  return (
    <Link
      href="/app"
      aria-label="Think-Winners home"
      className={cn(
        "flex min-h-11 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-ring",
        className,
      )}
    >
      <Image
        src="/think-winners/logo-mark-navy.png"
        alt=""
        width={480}
        height={361}
        className={cn("w-auto shrink-0", markOnly ? "h-6" : "h-7")}
        priority
      />
      {markOnly ? null : (
        <span className="whitespace-nowrap text-xl font-semibold text-foreground">Think-Winners</span>
      )}
    </Link>
  );
}
