import { geoOptions, type GeoLevel } from "./geo-options";
import type { GeoFilter } from "@/lib/admin-list";

// A shared, no-JS filter bar for the admin lists (CR-0028): a GET form with an
// optional text search, an optional geographic cascade (state → LGA → ward →
// polling unit), and an optional status select. Submitting reloads the page with
// the chosen values in the URL, so a filtered view is linkable and needs no
// client JS — the same approach as GeoPicker and the existing roster search.
//
// Geography is reference data (world-readable), and this never widens scope: a
// `locked` level comes from the caller's own profile and cannot be changed, so a
// scoped admin only ever filters *within* their area.

export type StatusOption = { value: string; label: string };

type Props = {
  /** The page path the form submits back to, e.g. "/app/members". */
  basePath: string;
  /** Current values from the URL. */
  current: { q: string } & GeoFilter & { status?: string };
  /** The caller's own fixed scope; those levels are not shown as pickable. */
  locked: GeoFilter;
  searchPlaceholder: string;
  /** Omit to hide the geographic cascade (e.g. a surface without geography). */
  showGeo?: boolean;
  /** Deepest geographic level offered (default polling_unit). Caps the cascade for
   *  surfaces whose rows only reach a given level, e.g. a Team tier of State admins. */
  maxDepth?: GeoLevel;
  /** Omit to hide the status select. */
  statusOptions?: StatusOption[];
  statusLabel?: string;
  /** Extra params to preserve across submits (e.g. the Team `level` tab). */
  hiddenFields?: Record<string, string>;
  /** True when any filter is active, to show the Clear link. */
  hasActiveFilters: boolean;
};

const selectClass =
  "min-h-11 w-full rounded-md border border-control bg-surface px-3 text-base text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-ring";

export async function AdminFilterBar({
  basePath,
  current,
  locked,
  searchPlaceholder,
  showGeo = false,
  maxDepth = "polling_unit",
  statusOptions,
  statusLabel = "Status",
  hiddenFields = {},
  hasActiveFilters,
}: Props) {
  const places = showGeo ? await geoOptions(locked, current, maxDepth) : null;

  const geoSelect = (
    name: string,
    label: string,
    allLabel: string,
    options: { id: string; name: string }[] | null,
    value: string | undefined,
  ) => {
    if (!options) return null; // locked, or parent not chosen yet
    return (
      <label className="flex min-w-0 flex-1 basis-40 flex-col gap-1.5">
        <span className="text-sm font-semibold text-foreground">{label}</span>
        <select name={name} defaultValue={value ?? ""} className={selectClass}>
          <option value="">{allLabel}</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </label>
    );
  };

  return (
    <form method="get" action={basePath} className="mt-6 flex flex-col gap-3">
      {Object.entries(hiddenFields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {/* Changing the geography cascade resets to page 1: no cursor is carried. */}

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-[2] basis-56 flex-col gap-1.5">
          <span className="text-sm font-semibold text-foreground">Search</span>
          <input
            type="search"
            name="q"
            defaultValue={current.q}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="min-h-11 w-full rounded-md border border-control bg-surface px-3 text-base text-foreground placeholder:text-muted focus:outline-2 focus:outline-offset-1 focus:outline-ring"
          />
        </label>

        {statusOptions ? (
          <label className="flex min-w-0 flex-1 basis-40 flex-col gap-1.5">
            <span className="text-sm font-semibold text-foreground">{statusLabel}</span>
            <select name="status" defaultValue={current.status ?? ""} className={selectClass}>
              <option value="">All</option>
              {statusOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {places ? (
        <div className="flex flex-wrap items-end gap-3">
          {geoSelect("state", "State", "All states", places.state, current.state_id)}
          {geoSelect("lga", "LGA", "All LGAs", places.lga, current.lga_id)}
          {geoSelect("ward", "Ward", "All wards", places.ward, current.ward_id)}
          {geoSelect("pu", "Polling unit", "All polling units", places.polling_unit, current.polling_unit_id)}
        </div>
      ) : null}

      <div className="flex gap-2">
        <button
          type="submit"
          className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          Apply
        </button>
        {hasActiveFilters ? (
          <a
            href={basePath}
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-ring px-4 text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            Clear
          </a>
        ) : null}
      </div>
    </form>
  );
}
