import Link from "next/link";
import { PAGE_SIZE, buildQuery } from "@/lib/admin-list";
import { number } from "@/lib/home";
import { buttonClasses } from "./button";

/** The most one page grows to on a phone, before it moves on to the next. */
export const MAX_SHOWN = 500;

/** How many rows to show, from the address: 50, 100, … 500. */
export function parseShown(raw: string | undefined): number {
  const steps = Math.ceil((Number.parseInt(raw ?? "", 10) || PAGE_SIZE) / PAGE_SIZE);
  return Math.min(MAX_SHOWN, Math.max(1, steps) * PAGE_SIZE);
}

/**
 * Where you are in a long list. A computer goes back and forth; a phone adds the
 * next fifty below the ones already there.
 */
export function ListPager({
  basePath,
  params,
  page,
  shown,
  rows,
  total,
  hasMore,
}: {
  basePath: string;
  /** Filters to keep. */
  params: Record<string, string>;
  /** 1-based, in steps of PAGE_SIZE. */
  page: number;
  /** How many rows were asked for. */
  shown: number;
  /** How many arrived. */
  rows: number;
  /** Null when it could not be counted. */
  total: number | null;
  hasMore: boolean;
}) {
  if (rows === 0) return null;
  const first = (page - 1) * PAGE_SIZE + 1;
  const last = first + rows - 1;
  const href = (p: number, show = PAGE_SIZE) => ({
    pathname: basePath,
    query: buildQuery({
      ...params,
      page: p > 1 ? String(p) : undefined,
      show: show > PAGE_SIZE ? String(show) : undefined,
    }),
  });
  const next = page + shown / PAGE_SIZE;
  const button = buttonClasses({ variant: "secondary" });
  const off = buttonClasses({
    variant: "secondary",
    className: "pointer-events-none border-border! bg-slate-100! text-slate-500!",
  });
  const paged = page > 1 || hasMore;
  const more = total === null ? PAGE_SIZE : Math.min(PAGE_SIZE, Math.max(1, total - last));

  return (
    <nav
      aria-label="Pages"
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-end"
    >
      <p role="status" className="text-center text-sm text-muted">
        {number(first)} to {number(last)}
        {total === null ? "" : ` of ${number(total)}`}
      </p>
      {paged ? (
        <div className="flex gap-3 max-lg:hidden">
          {page > 1 ? (
            <Link href={href(page - 1)} rel="prev" className={button}>
              Previous
            </Link>
          ) : (
            <span className={off}>Previous</span>
          )}
          {hasMore ? (
            <Link href={href(next)} rel="next" className={button}>
              Next
            </Link>
          ) : (
            <span className={off}>Next</span>
          )}
        </div>
      ) : null}
      {hasMore ? (
        <Link
          href={shown < MAX_SHOWN ? href(page, shown + PAGE_SIZE) : href(next)}
          scroll={shown >= MAX_SHOWN}
          className={`${button} lg:hidden`}
        >
          Show {more} more
        </Link>
      ) : null}
      {page > 1 ? (
        <Link href={href(1)} className={`${button} lg:hidden`}>
          Back to the first
        </Link>
      ) : null}
    </nav>
  );
}
