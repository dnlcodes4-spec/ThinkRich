import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusPill, type MemberStatus } from "@/components/ui/status-pill";
import { dayMonth, shortDate } from "@/lib/dates";

export type NewPerson = {
  id: string;
  full_name: string;
  membership_number: string;
  status: MemberStatus;
  created_at: string;
  /** "Oregun, Ikeja". A leader's voters all live in one place, so no line. */
  place?: string;
};

const nameLink =
  "rounded-sm font-semibold text-primary hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function NewestPeople({
  people,
  noun,
  seeAll,
  show,
  emptyText,
}: {
  /** Null when the list could not be read, which is not the same as empty. */
  people: NewPerson[] | null;
  noun: "voter" | "member";
  seeAll: string;
  /** The right-hand detail: a leader follows status, a coordinator the date. */
  show: "status" | "date";
  emptyText: string;
}) {
  const columns: Column<NewPerson>[] = [
    {
      key: "name",
      header: noun === "voter" ? "Voter" : "Member",
      render: (p) => (
        <>
          <Link href={`/app/members/${p.id}`} className={`${nameLink} text-base`}>
            {p.full_name}
          </Link>
          {p.place ? <p className="text-sm text-muted">{p.place}</p> : null}
          {/* A small laptop has no room for the number's own column. */}
          <p className="font-mono text-sm text-muted xl:hidden">{p.membership_number}</p>
        </>
      ),
    },
    {
      key: "number",
      header: "Membership number",
      className: "max-xl:hidden",
      render: (p) => <span className="font-mono">{p.membership_number}</span>,
    },
    { key: "date", header: "Registered", render: (p) => shortDate(p.created_at) },
    ...(show === "status"
      ? [{ key: "status", header: "Status", render: (p: NewPerson) => <StatusPill status={p.status} /> }]
      : []),
  ];

  const any = people !== null && people.length > 0;
  return (
    <section aria-labelledby="newest">
      <div className="flex items-center justify-between gap-4 pb-2 lg:pb-3">
        <h2 id="newest" className="text-lg font-semibold text-foreground">
          Newest {noun}s
        </h2>
        {any ? (
          <Link
            href="/app/members"
            className={buttonClasses({ variant: "secondary", size: "sm", className: "max-lg:hidden" })}
          >
            {seeAll}
          </Link>
        ) : null}
      </div>

      {people === null ? (
        <p className="border-t border-border-strong py-4 text-base text-muted">
          This list could not be loaded. Reload the page to try again.
        </p>
      ) : people.length === 0 ? (
        <EmptyState icon="members" title={`No ${noun}s yet`} description={emptyText} />
      ) : (
        <>
          <DataTable
            className="max-lg:hidden"
            caption={`Newest ${noun}s`}
            columns={columns}
            rows={people}
            getRowKey={(p) => p.id}
          />
          <ul className="border-t border-border-strong lg:hidden">
            {people.map((p) => (
              <li
                key={p.id}
                className="relative flex items-start justify-between gap-4 border-b border-border py-3 hover:bg-selected"
              >
                <div className="min-w-0">
                  <Link
                    href={`/app/members/${p.id}`}
                    className="text-base font-semibold break-words text-foreground after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
                  >
                    {p.full_name}
                  </Link>
                  {p.place ? <p className="text-sm text-muted">{p.place}</p> : null}
                  <p className="font-mono text-sm text-muted">{p.membership_number}</p>
                </div>
                {show === "status" ? (
                  <StatusPill status={p.status} />
                ) : (
                  <p className="shrink-0 pt-0.5 text-sm text-muted">{dayMonth(p.created_at)}</p>
                )}
              </li>
            ))}
          </ul>
          <Link
            href="/app/members"
            className={buttonClasses({ variant: "secondary", className: "mt-4 w-full lg:hidden" })}
          >
            {seeAll}
          </Link>
        </>
      )}
    </section>
  );
}
