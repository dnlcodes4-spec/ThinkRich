import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCaller } from "@/lib/auth/caller";
import { getCallerPartner } from "@/lib/auth/partner";
import { CommunityLinks } from "@/components/community-links";
import { Icon } from "@/components/app-shell/icons";
import { navForRole, navSections, phoneTabs } from "@/components/app-shell/nav";
import { buttonClasses } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "More",
  robots: { index: false, follow: false },
};

// Where the phone's More tab leads: every destination the bottom bar has no room
// for, under the same headings as the desktop menu. The lists mirror what the
// role may open; each page still checks for itself.
export default async function MorePage() {
  const { profile } = await requireCaller();
  const partner = await getCallerPartner();
  const { overflow } = phoneTabs(
    navForRole(profile.role, partner.state === "active" ? partner.kind : undefined),
  );
  if (!overflow.length) redirect("/app");
  const action = overflow.find((i) => i.primary);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-6">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">More</h1>
        {action ? (
          <Link href={action.href} className={buttonClasses({ size: "lg", className: "w-full" })}>
            <Icon name="plus" className="size-5" />
            {action.label}
          </Link>
        ) : null}
      </div>
      {navSections(overflow).map(({ title = "Voting", items }) => (
        <section key={title} aria-label={title}>
          <h2 className="pb-1 text-sm font-semibold text-muted">{title}</h2>
          <ul>
            {items.map((item) => (
              <li key={item.href} className="border-b border-border">
                <Link
                  href={item.href}
                  className="flex min-h-13 items-center gap-3 text-base text-foreground transition-colors hover:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <Icon name={item.icon} className="size-5 shrink-0 text-primary" />
                  <span className="flex-1">{item.label}</span>
                  <Icon name="chevron" className="size-4.5 shrink-0 -rotate-90 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {/* The side menu has these on a computer. */}
      <CommunityLinks className="lg:hidden" />
    </main>
  );
}
