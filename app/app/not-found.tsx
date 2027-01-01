import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { FullPageMessage } from "@/components/ui/full-page-message";
import { getCaller } from "@/lib/auth/caller";

// Shown when an /app/* route calls notFound(), most often a member detail page
// for a record outside the caller's scope. The wording deliberately does not
// distinguish "does not exist" from "not yours to see", so the page never
// confirms the existence of a record RLS is hiding.
export default async function AppNotFound() {
  // A member has no voters list, so they are not offered one.
  const caller = await getCaller();
  const hasVoters = caller.status === "ok" && caller.profile.role !== "member";
  return (
    <FullPageMessage
      drawing="missing"
      title="We could not find that page"
      actions={
        <>
          <Link href="/app" className={buttonClasses()}>
            Go to home
          </Link>
          {hasVoters ? (
            <Link href="/app/members" className={buttonClasses({ variant: "secondary" })}>
              See voters
            </Link>
          ) : null}
        </>
      }
    >
      It does not exist, or it is outside the area you look after.
    </FullPageMessage>
  );
}
