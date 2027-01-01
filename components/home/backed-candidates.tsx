import Link from "next/link";
import { Icon } from "@/components/app-shell/icons";
import { buttonClasses } from "@/components/ui/button";

export type BackedCandidate = {
  id: string;
  name: string;
  office: string;
  /** Matches the section id on /app/vote. */
  officeKey: string;
  party: string | null;
  photoUrl: string | null;
};

export function BackedCandidates({ candidates }: { candidates: BackedCandidate[] | null }) {
  const any = candidates !== null && candidates.length > 0;
  return (
    <section aria-labelledby="backed">
      <div className="flex items-start justify-between gap-4 pb-3">
        <div>
          <h2 id="backed" className="text-lg font-semibold text-foreground lg:text-xl">
            Who to vote for
          </h2>
          {any ? <p className="text-sm text-muted">Backed by the movement where you live</p> : null}
        </div>
        <Link
          href="/app/vote"
          className={buttonClasses({ variant: "secondary", className: "max-lg:hidden" })}
        >
          See everyone standing
        </Link>
      </div>

      {any ? (
        <ul className="border-t border-border">
          {candidates.map((c) => (
            <li
              key={c.id}
              className="relative flex items-center gap-4 border-b border-border py-4 hover:bg-selected"
            >
              <span className="grid h-16 w-12 shrink-0 place-items-center overflow-hidden rounded-md bg-nav-active text-accent">
                {c.photoUrl ? (
                  // Public campaign image, the same file the candidates page shows.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.photoUrl} alt="" className="size-full object-cover" />
                ) : (
                  <Icon name="profile" className="size-6" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">{c.office}</p>
                <Link
                  href={`/app/vote#${c.officeKey}`}
                  className="text-base font-semibold break-words text-foreground after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
                >
                  {c.name}
                </Link>
                {c.party ? <p className="text-sm text-muted">{c.party}</p> : null}
              </div>
              <Icon name="chevron" className="size-5 shrink-0 -rotate-90 text-muted" />
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-border pt-4 text-base text-muted">
          {candidates === null
            ? "The candidates could not be loaded. Reload the page to try again."
            : "The movement has not backed anyone where you live yet. You can still see who is standing."}
        </p>
      )}

      <Link
        href="/app/vote"
        className={buttonClasses({ variant: "secondary", className: "mt-4 w-full lg:hidden" })}
      >
        See everyone standing
      </Link>
    </section>
  );
}
