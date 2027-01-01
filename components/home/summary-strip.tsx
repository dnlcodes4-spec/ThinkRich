import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { Icon } from "@/components/app-shell/icons";
import { memberStatusLabel } from "@/lib/terms";
import { cn } from "@/lib/cn";
import type { OwnMember } from "./data";

export type SummaryItem = {
  key: string;
  title: React.ReactNode;
  detail?: React.ReactNode;
  /** `download` is for the card: a file, not a page, so not a <Link>. */
  link?: { href: string; label: string; download?: boolean };
  /** In place of a link, for something done on the spot. */
  control?: React.ReactNode;
  /** `phone`: the computer has this elsewhere. `computer`: the phone does. */
  only?: "phone" | "computer";
};

/**
 * The few things worth acting on, under the headline. Side by side on a wide
 * computer, rows with a button on a small one, tappable rows on a phone.
 */
export function SummaryStrip({ items }: { items: SummaryItem[] }) {
  if (items.length === 0) return null;
  const lastOnComputer = items.findLast((i) => i.only !== "phone");
  return (
    <ul
      className={cn(
        "border-y border-border xl:flex",
        items.every((i) => i.only === "phone") && "lg:hidden",
      )}
    >
      {items.map((item) => {
        const { key, title, detail, link, control, only } = item;
        return (
        <li
          key={key}
          className={cn(
            "relative flex min-h-13 items-center justify-between gap-4 border-border py-3 not-first:border-t max-lg:has-[a]:hover:bg-selected",
            "xl:flex-1 xl:px-6 xl:py-4 xl:not-first:border-t-0 xl:not-first:border-l xl:first:pl-0",
            item === lastOnComputer && "xl:pr-0",
            only === "phone" && "lg:hidden",
            only === "computer" && "max-lg:hidden",
          )}
        >
          <div className="min-w-0">
            <p className="text-base font-semibold text-foreground lg:text-sm">{title}</p>
            {detail ? <p className="text-sm text-muted">{detail}</p> : null}
          </div>
          {control ?? (link ? <ItemLink {...link} name={title} /> : null)}
        </li>
        );
      })}
    </ul>
  );
}

function ItemLink({
  href,
  label,
  download,
  name,
}: NonNullable<SummaryItem["link"]> & { name: React.ReactNode }) {
  // One of these is always display:none, so a screen reader meets only one.
  const phone = (
    <>
      <span className={label ? undefined : "sr-only"}>{label || name}</span>
      <Icon name="chevron" className="size-5 -rotate-90" />
    </>
  );
  const phoneClass =
    "flex shrink-0 items-center gap-2 text-sm text-muted after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring lg:hidden";
  const buttonClass = buttonClasses({ variant: "secondary", size: "sm", className: "shrink-0 max-lg:hidden" });
  return download ? (
    <>
      <a href={href} className={phoneClass}>
        {phone}
      </a>
      <a href={href} className={buttonClass}>
        {label}
      </a>
    </>
  ) : (
    <>
      <Link href={href} className={phoneClass}>
        {phone}
      </Link>
      <Link href={href} className={buttonClass}>
        {label}
      </Link>
    </>
  );
}

/** Says that something is missing, so a failed read never looks like "nothing to do". */
export function unreadItem(failed: boolean): SummaryItem[] {
  if (!failed) return [];
  return [{ key: "unread", title: "Some figures could not be loaded", detail: "Reload the page to try again" }];
}

/** The caller's own membership, on every staff home (CR-0009 §3.5, CR-0014). */
export function membershipItem(me: OwnMember | null): SummaryItem[] {
  if (!me) return [];
  return [
    {
      key: "membership",
      title: (
        <>
          Your membership<span className="font-normal">, {memberStatusLabel(me.status).toLowerCase()}</span>
        </>
      ),
      detail: <span className="font-mono">{me.membership_number}</span>,
      // The route refuses a paused or removed membership, so no dead link.
      link:
        me.status === "active"
          ? { href: `/app/members/${me.id}/card`, label: "Download card", download: true }
          : undefined,
    },
  ];
}
