import { createClient } from "@/lib/supabase/server";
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
  maxDepth?: "state" | "lga" | "ward" | "polling_unit";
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
  const supabase = showGeo ? await createClient() : null;
  const depthRank = { state: 0, lga: 1, ward: 2, polling_unit: 3 } as const;
  const reaches = (level: keyof typeof depthRank) => depthRank[level] <= depthRank[maxDepth];

  // Only load the options for levels the caller can actually pick: a level is
  // pickable when it is not locked and its parent is chosen (or unscoped).
  const stateId = locked.state_id ?? current.state_id;
  const lgaId = locked.lga_id ?? current.lga_id;
  const wardId = locked.ward_id ?? current.ward_id;

  const [states, lgas, wards, units] = supabase
    ? await Promise.all([
        locked.state_id || !reaches("state")
          ? null
          : supabase.from("states").select("id, name").order("name").then((r) => r.data ?? []),
        !locked.lga_id && stateId && reaches("lga")
          ? supabase.from("lgas").select("id, name").eq("state_id", stateId).order("name").then((r) => r.data ?? [])
          : null,
        !locked.ward_id && lgaId && reaches("ward")
          ? supabase.from("wards").select("id, name").eq("lga_id", lgaId).order("name").then((r) => r.data ?? [])
          : null,
        !locked.polling_unit_id && wardId && reaches("polling_unit")
          ? supabase.from("polling_units").select("id, name").eq("ward_id", wardId).order("name").then((r) => r.data ?? [])
          : null,
      ])
    : [null, null, null, null];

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

      {showGeo ? (
        <div className="flex flex-wrap items-end gap-3">
          {reaches("state") ? geoSelect("state", "State", "All states", states, current.state_id) : null}
          {reaches("lga") ? geoSelect("lga", "LGA", "All LGAs", lgas, current.lga_id) : null}
          {reaches("ward") ? geoSelect("ward", "Ward", "All wards", wards, current.ward_id) : null}
          {reaches("polling_unit") ? geoSelect("pu", "Polling unit", "All polling units", units, current.polling_unit_id) : null}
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
