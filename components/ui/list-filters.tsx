"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import { startNavProgress } from "@/components/app-shell/nav-progress";
import { Icon } from "@/components/app-shell/icons";
import { sanitizeQuery } from "@/lib/admin-list";
import { cn } from "@/lib/cn";
import { Button, buttonClasses } from "./button";
import { Input } from "./input";
import { Modal } from "./modal";
import { Select } from "./select";

// The filters above a list (CR-0034). What is chosen lives in the address, so a
// filtered list can be linked to, and the server does the filtering. Every
// choice applies at once: there is no Apply button to forget.
//
// <ListFilters> holds the state. Inside it, <FilterRow> is the row on a computer
// and <FilterButton> opens the same choices from the bottom on a phone.

const WAIT_MS = 400;
type Params = Record<string, string>;

export type FilterSelect = {
  /** The name in the address, e.g. "lga". */
  name: string;
  label: string;
  /** What "no choice" reads as, e.g. "All LGAs". */
  any: string;
  options: { value: string; label: string }[];
  /** Choices that stop making sense when this one changes, e.g. the ward. */
  resets?: string[];
};
export type FilterToggle = { name: string; value: string; label: string; count: number | null };
type Setup = {
  basePath: string;
  /** What is on now, without the page number. */
  params: Params;
  /** In the address but not a filter, e.g. which list this is. "Clear filters" leaves it. */
  keep?: Params;
  searchLabel: string;
  selects: FilterSelect[];
  toggles: FilterToggle[];
  /** How many are on. */
  active: number;
};

type Filters = Setup & {
  text: string;
  type: (value: string) => void;
  choose: (patch: Params) => void;
  clear: () => void;
};
const Context = createContext<Filters | null>(null);
function useFilters() {
  const value = useContext(Context);
  if (!value) throw new Error("Use this inside <ListFilters>.");
  return value;
}

export function ListFilters({ children, ...setup }: Setup & { children: ReactNode }) {
  const { basePath, params } = setup;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // A choice shows straight away, before the new list arrives.
  const [shown, setShown] = useOptimistic(params);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The last address asked for, until it arrives. Undoing a choice before then
  // has to be compared with this, not with the list still on screen.
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!pending) asked.current = null;
  }, [pending]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const q = params.q ?? "";
  const [text, setText] = useState(q);
  // What we sent and have not heard back about. A `q` that is not one of these
  // came from elsewhere (Back, a link), so the box follows it. One that is must
  // not overwrite what has been typed since.
  const [sent, setSent] = useState<string[]>([]);
  const [seen, setSeen] = useState(q);
  if (seen !== q) {
    setSeen(q);
    const at = sent.indexOf(q);
    if (at < 0) setText(q);
    setSent(at < 0 ? [] : sent.slice(at + 1));
  }
  const [wasPending, setWasPending] = useState(pending);
  if (wasPending !== pending) {
    setWasPending(pending);
    if (!pending) setSent([]);
  }

  function go(next: Params, how: "push" | "replace") {
    clearTimeout(timer.current);
    const kept = Object.fromEntries(Object.entries({ ...setup.keep, ...next }).filter(([, v]) => v));
    const address = new URLSearchParams(kept).toString();
    if (address === (asked.current ?? new URLSearchParams(params).toString())) return;
    asked.current = address;
    startNavProgress();
    setSent((s) => ((kept.q ?? "") === (s.at(-1) ?? q) ? s : [...s, kept.q ?? ""]));
    startTransition(() => {
      setShown(kept);
      router[how](address ? `${basePath}?${address}` : basePath, { scroll: false });
    });
  }

  const filters: Filters = {
    ...setup,
    params: shown,
    text,
    type(value) {
      setText(value);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => go({ ...shown, q: sanitizeQuery(value) }, "replace"), WAIT_MS);
    },
    // Whatever is half typed goes along with the choice.
    choose: (patch) => go({ ...shown, q: sanitizeQuery(text), ...patch }, "push"),
    clear() {
      setText("");
      go({ ...setup.keep }, "push");
    },
  };
  return <Context value={filters}>{children}</Context>;
}

const without = (names: string[] = []) => Object.fromEntries(names.map((n) => [n, ""]));

/** On a computer: one row. */
export function FilterRow() {
  const { basePath, params, keep, searchLabel, selects, toggles, active, text, type, choose, clear } = useFilters();
  return (
    // A real form, so the list can still be filtered before the page has woken up.
    <form
      role="search"
      method="get"
      action={basePath}
      onSubmit={(e) => {
        e.preventDefault();
        choose({});
      }}
      className="flex flex-wrap items-center gap-x-6 gap-y-3 max-lg:hidden"
    >
      {Object.entries(keep ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="relative w-80">
        <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          name="q"
          value={text}
          onChange={(e) => type(e.target.value)}
          aria-label={searchLabel}
          placeholder={searchLabel}
          className="h-10 w-full rounded-md border border-control bg-surface pr-3 pl-11 text-sm text-foreground placeholder:text-muted focus:outline-2 focus:outline-offset-2 focus:outline-ring"
        />
      </div>
      {selects.map((s) => (
        <label key={s.name} className="flex items-center gap-2 text-sm text-muted">
          {s.label}
          <select
            name={s.name}
            value={params[s.name] ?? ""}
            onChange={(e) => choose({ ...without(s.resets), [s.name]: e.target.value })}
            className="h-10 max-w-56 truncate rounded-md border border-border-strong bg-surface pl-4 text-sm font-medium text-foreground hover:bg-selected focus:outline-2 focus:outline-offset-2 focus:outline-ring"
          >
            <option value="">{s.any}</option>
            {s.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ))}
      <div className="flex gap-3">
        {toggles.map((t) => (
          <Toggle key={t.value} toggle={t} />
        ))}
        {active ? (
          <Button variant="secondary" onClick={clear}>
            Clear filters
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function Toggle({ toggle, className }: { toggle: FilterToggle; className?: string }) {
  const { params, choose } = useFilters();
  const on = params[toggle.name] === toggle.value;
  return (
    <Button
      variant="secondary"
      aria-pressed={on}
      onClick={() => choose({ [toggle.name]: on ? "" : toggle.value })}
      className={cn(className, on && "border-primary! bg-nav-active!")}
    >
      {toggle.label}
      {toggle.count !== null ? (
        <span className={on ? undefined : "text-muted"}>{toggle.count.toLocaleString("en-GB")}</span>
      ) : null}
    </Button>
  );
}

/** On a phone: a button that opens the same choices from the bottom. */
export function FilterButton({ showLabel }: { showLabel: string }) {
  const { params, searchLabel, selects, toggles, active, text, type, choose, clear } = useFilters();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" aria-haspopup="dialog" onClick={() => setOpen(true)} className="w-full">
        <Icon name="filter" className="size-5" />
        Filter
        {active ? <span className="font-semibold text-primary">{active} on</span> : null}
      </Button>
      {open ? (
        <Modal onClose={() => setOpen(false)} title="Filter" calm>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              choose({});
              setOpen(false);
            }}
            className="mt-5 flex flex-col gap-4"
          >
            <Input label={searchLabel} type="search" name="q" value={text} onChange={(e) => type(e.target.value)} />
            {selects.map((s) => (
              <Select
                key={s.name}
                label={s.label}
                value={params[s.name] ?? ""}
                onChange={(e) => choose({ ...without(s.resets), [s.name]: e.target.value })}
              >
                <option value="">{s.any}</option>
                {s.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            ))}
            {toggles.map((t) => (
              <Toggle key={t.value} toggle={t} className="w-full" />
            ))}
            <div className="mt-2 flex flex-col gap-3">
              <Button type="submit">{showLabel}</Button>
              {active ? (
                <Button variant="secondary" onClick={clear}>
                  Clear filters
                </Button>
              ) : null}
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

/** For "No one matches". */
export function ClearFilters() {
  const { clear } = useFilters();
  return (
    <button type="button" onClick={clear} className={buttonClasses({ variant: "secondary" })}>
      Clear filters
    </button>
  );
}
