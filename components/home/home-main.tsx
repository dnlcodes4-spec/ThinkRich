import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { Icon } from "@/components/app-shell/icons";

/** The main action on a phone. From tablet up the header already carries it. */
export function PhoneRegister({ label }: { label: string }) {
  return (
    <Link href="/app/register" className={buttonClasses({ className: "w-full md:hidden" })}>
      <Icon name="plus" className="size-5" />
      {label}
    </Link>
  );
}
