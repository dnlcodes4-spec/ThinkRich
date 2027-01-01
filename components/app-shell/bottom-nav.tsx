"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { Icon } from "./icons";
import { activeItem, phoneTabs, type NavItem } from "./nav";

const MORE: NavItem = { href: "/app/more", label: "More", icon: "more" };

// Phone and tablet tabs (below lg). Up to five destinations fit; a longer list
// keeps its first four and puts the rest on the /app/more page, which stays lit
// while someone is on any page reached from it.
export function BottomNav({ items, pending }: { items: NavItem[]; pending: number }) {
  const pathname = usePathname();
  const { tabs, overflow } = phoneTabs(items);
  const current = activeItem(pathname, items);
  const shown = overflow.length ? [...tabs, MORE] : tabs;

  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 z-30 flex border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {shown.map((item) => {
        const active =
          item === MORE
            ? pathname === MORE.href || (current !== undefined && overflow.includes(current))
            : item === current;
        const count = item.href === "/app/corrections" ? pending : 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs transition-colors",
              "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
              active ? "font-semibold text-primary" : "font-medium text-muted",
            )}
          >
            <Icon name={item.icon} className="size-6 shrink-0" />
            <span>{item.short ?? item.label}</span>
            {count > 0 ? <span className="sr-only">, {count} waiting</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
