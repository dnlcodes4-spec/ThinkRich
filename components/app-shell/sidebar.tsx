"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";
import { cn } from "@/lib/cn";
import { CommunityLinks } from "@/components/community-links";
import { Brand } from "./brand";
import { Icon } from "./icons";
import { activeItem, navSections, type NavItem } from "./nav";

// Desktop menu (lg+): the everyday destinations first, then named groups, with
// the records group held at the bottom. Registering is the header's button, and
// the account menu lives in the header at every size, so neither is repeated here.
export function Sidebar({ items, pending }: { items: NavItem[]; pending: number }) {
  const pathname = usePathname();
  const current = activeItem(pathname, items);
  const id = useId();

  return (
    <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col border-r border-border bg-surface-muted lg:flex xl:w-68">
      <div className="flex h-16 shrink-0 items-center px-4">
        <Brand />
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-4 overflow-y-auto px-2 pb-3 xl:px-3 pt-2">
        {navSections(items).map((section, i) => {
          const headingId = `${id}-${i}`;
          const pinned = section.title === "Records";
          return (
            <div key={section.title ?? "everyday"} className={pinned ? "mt-auto" : undefined}>
              {section.title ? (
                <h2
                  id={headingId}
                  className={pinned ? "sr-only" : "px-3 pb-1 text-sm font-semibold text-muted"}
                >
                  {section.title}
                </h2>
              ) : null}
              <ul aria-labelledby={section.title ? headingId : undefined} className="flex flex-col gap-0.5">
                {section.items.map((item) => {
                  const active = item === current;
                  const count = item.href === "/app/corrections" ? pending : 0;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex min-h-9 items-center gap-2.5 rounded-md px-3 xl:gap-3 text-base transition-colors",
                          "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                          active
                            ? "bg-nav-active font-semibold text-primary"
                            : "font-medium text-foreground hover:bg-selected",
                        )}
                      >
                        <Icon name={item.icon} className="size-5 shrink-0" />
                        <span className="min-w-0 flex-1">{item.label}</span>
                        {count > 0 ? (
                          <span className="rounded-full bg-border px-2 text-xs font-semibold text-foreground">
                            {count > 99 ? "99+" : count}
                            <span className="sr-only"> waiting</span>
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="shrink-0 border-t border-border px-6 py-3">
        <CommunityLinks />
      </div>
    </aside>
  );
}
