import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { Icon } from "@/components/app-shell/icons";

/** The page column for the homes with a side menu. Lines up with the header. */
export function HomeMain({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
  );
}

/** The main action on a phone. From tablet up the header already carries it. */
export function PhoneRegister({ label }: { label: string }) {
  return (
    <Link href="/app/register" className={buttonClasses({ className: "w-full md:hidden" })}>
      <Icon name="plus" className="size-5" />
      {label}
    </Link>
  );
}
