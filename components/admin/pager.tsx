import Link from "next/link";
import { buildQuery } from "@/lib/admin-list";

// Prev / Next pager for the admin lists (CR-0028). Offset-based (a `page` param),
// which is simple, linkable, and supports both directions without a reverse
// keyset query — more than enough at admin-list sizes. It preserves the active
// filters so paging never drops the search/scope/status you set.

type Props = {
  basePath: string;
  /** Active filter params to preserve (q, state, lga, ward, pu, status, level…). */
  params: Record<string, string | undefined>;
  /** Current 1-based page. */
  page: number;
  /** Whether a next page exists (from the over-fetched extra row). */
  hasMore: boolean;
};

export function Pager({ basePath, params, page, hasMore }: Props) {
  if (page <= 1 && !hasMore) return null; // single page: no controls needed

  const href = (p: number) => ({
    pathname: basePath,
    query: buildQuery({ ...params, page: p > 1 ? String(p) : undefined }),
  });

  const linkClass =
    "inline-flex min-h-11 items-center justify-center rounded-md border border-ring px-4 text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted";
  const disabledClass =
    "inline-flex min-h-11 items-center justify-center rounded-md border border-border px-4 text-sm font-semibold text-muted opacity-50";

  return (
    <nav className="mt-6 flex items-center justify-between gap-3" aria-label="Pagination">
      {page > 1 ? (
        <Link href={href(page - 1)} rel="prev" className={linkClass}>
          ← Previous
        </Link>
      ) : (
        <span className={disabledClass} aria-disabled="true">
          ← Previous
        </span>
      )}

      <span className="text-xs text-muted">Page {page}</span>

      {hasMore ? (
        <Link href={href(page + 1)} rel="next" className={linkClass}>
          Next →
        </Link>
      ) : (
        <span className={disabledClass} aria-disabled="true">
          Next →
        </span>
      )}
    </nav>
  );
}
