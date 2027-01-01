"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { Brand } from "./brand";
import { Icon } from "./icons";
import { activeItem, type NavItem } from "./nav";
import { PersonSearch } from "./person-search";
import { UserMenu } from "./user-menu";

// Pages every role can open that are not menu destinations.
const OTHER_TITLES: [string, string][] = [
  ["/app/account", "Your account"],
  ["/app/notifications", "Notifications"],
  ["/app/profile", "Your details"],
  ["/app/more", "More"],
];

// Top bar. On a computer: the page name, person search, the role's main action,
// then notifications and the account menu. On a phone: the mark and icons only.
//
// `variant="bar"` is the member's layout: three places to go do not need a side
// menu, so the destinations sit in the bar itself.
export function AppHeader({
  items,
  name,
  roleLabel,
  email,
  unread,
  canSearch,
  variant = "side",
}: {
  items: NavItem[];
  name: string;
  roleLabel: string;
  email: string;
  unread: number;
  canSearch: boolean;
  variant?: "side" | "bar";
}) {
  const pathname = usePathname();
  const current = activeItem(pathname, items);
  const action = items.find((i) => i.primary);
  const title =
    current?.label ?? OTHER_TITLES.find(([p]) => pathname === p || pathname.startsWith(p + "/"))?.[1];
  const bar = variant === "bar";

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-surface">
      <div
        className={cn(
          "flex h-14 items-center gap-3 pl-4 pr-2 md:gap-4 md:px-6 lg:h-16",
          bar ? "mx-auto w-full max-w-5xl lg:gap-8" : "lg:px-8",
        )}
      >
        {/* No menu (a suspended partner) means no side menu to carry the mark. */}
        <Brand markOnly className={items.length ? "lg:hidden" : undefined} />
        {bar ? (
          <>
            <Brand className="hidden lg:flex" />
            <nav aria-label="Main" className="hidden gap-1 lg:flex">
              {items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={item === current ? "page" : undefined}
                  className={cn(
                    "flex h-10 items-center rounded-md px-3 text-base transition-colors",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    item === current
                      ? "bg-nav-active font-semibold text-primary"
                      : "font-medium text-foreground hover:bg-selected",
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </>
        ) : (
          <p className="hidden min-w-0 flex-1 text-sm font-semibold text-foreground lg:block">{title}</p>
        )}

        {canSearch ? <PersonSearch /> : null}

        <div
          className={cn(
            "flex items-center justify-end md:gap-3 lg:ml-0 lg:flex-1",
            // On a phone the search icon takes the free space instead.
            canSearch ? "md:ml-auto" : "ml-auto",
          )}
        >
          {action && current !== action ? (
            <Link
              href={action.href}
              className="hidden h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-primary pl-3 pr-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:flex lg:h-10"
            >
              <Icon name="plus" className="size-4.5" />
              {action.label}
            </Link>
          ) : null}
          <Link
            href="/app/notifications"
            aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
            aria-current={pathname === "/app/notifications" ? "page" : undefined}
            className="relative grid size-11 shrink-0 place-items-center rounded-md text-foreground transition-colors hover:bg-selected focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:size-10"
          >
            <Icon name="bell" className="size-5.5 lg:size-5" />
            {unread > 0 ? (
              <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-accent px-1 text-center text-xs leading-4 font-semibold text-accent-foreground">
                {unread > 99 ? "99+" : unread}
              </span>
            ) : null}
          </Link>
          <UserMenu name={name} roleLabel={roleLabel} email={email} />
        </div>
      </div>
    </header>
  );
}
