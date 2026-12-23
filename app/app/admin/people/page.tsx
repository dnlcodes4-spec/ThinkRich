import type { Metadata } from "next";
import Link from "next/link";
import { requireCaller } from "@/lib/auth/caller";
import { PersonLookup } from "./person-lookup";

export const metadata: Metadata = {
  title: "People",
  robots: { index: false, follow: false },
};

// Owner-only person lookup + complete erasure (CR-0032, ADR-0021). Lookup finds a
// person across all their records by any identifier; erasure hard-deletes the whole
// person with a pre-delete snapshot. The erase_person() RPC is the real control
// (super admin, re-checked in the database); this page only exposes it to the owner.
export default async function PeoplePage() {
  const { profile: me } = await requireCaller();

  if (me.role !== "super_admin") {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-6 py-16">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">People</h1>
        <p className="text-sm text-muted">This tool is for the owner (super admin).</p>
        <Link href="/app" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
          Back to your area
        </Link>
      </main>
    );
  }

  return (
    <main className="app-fade-in mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">People</h1>
      <p className="mt-1 text-sm text-muted">
        Find anyone across all their records by name, number, email, phone, NIN or voter&apos;s card. To
        honour a deletion request, you can remove a person completely. Erasure is permanent, takes a
        recovery snapshot first, and refuses while a leader still holds other voters.
      </p>
      <PersonLookup />
    </main>
  );
}
