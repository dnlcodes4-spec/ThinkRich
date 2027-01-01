"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/app-shell/icons";
import { cn } from "@/lib/cn";
import { controlClasses, FieldNote, labelClasses, LabelText } from "./field";

export type SelectOption = { id: string; name: string };

// Cap the rendered matches so a very long list (e.g. polling units) never mounts
// thousands of nodes at once. Typing narrows it well below this.
const RENDER_CAP = 100;

/** The option name with the part that matches what was typed in bold. */
function Match({ name, query }: { name: string; query: string }) {
  const q = query.trim();
  const at = q ? name.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (at < 0) return name;
  return (
    <>
      {name.slice(0, at)}
      <strong className="font-semibold">{name.slice(at, at + q.length)}</strong>
      {name.slice(at + q.length)}
    </>
  );
}

/**
 * A searchable single-select. The chosen id is submitted through a hidden input
 * named `name`, so it drops into a plain `<form action={serverAction}>` with no
 * extra wiring. Keyboard: type to filter, Up/Down to move, Enter to choose,
 * Escape to close. Accessible listbox pattern with `aria-activedescendant`.
 */
export function SearchSelect({
  name,
  label,
  options,
  placeholder = "Search…",
  required,
  error,
  defaultValue = "",
}: {
  name: string;
  label?: string;
  options: SelectOption[];
  placeholder?: string;
  required?: boolean;
  error?: string;
  defaultValue?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [selectedId, setSelectedId] = useState(defaultValue);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const baseId = useId();
  const listId = `${baseId}-list`;
  const labelId = `${baseId}-label`;

  const selected = options.find((o) => o.id === selectedId) ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, RENDER_CAP);
    const matches: SelectOption[] = [];
    for (const o of options) {
      if (o.name.toLowerCase().includes(q)) {
        matches.push(o);
        if (matches.length >= RENDER_CAP) break;
      }
    }
    return matches;
  }, [options, query]);

  const truncated = filtered.length >= RENDER_CAP;

  // Focus the search field when the popup opens.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // Keep the active option scrolled into view.
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function openMenu() {
    setOpen(true);
    setQuery("");
    // Start on the currently-selected option if it is visible.
    const idx = selected ? options.findIndex((o) => o.id === selected.id) : 0;
    setActive(idx >= 0 && idx < RENDER_CAP ? idx : 0);
  }

  function choose(opt: SelectOption) {
    setSelectedId(opt.id);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onInputKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const opt = filtered[active];
      if (opt) choose(opt);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(filtered.length - 1);
    }
  }

  return (
    <div className="flex flex-col gap-2" ref={rootRef}>
      {label ? (
        <span id={labelId} className={labelClasses}>
          <LabelText>{label}</LabelText>
        </span>
      ) : null}

      {/* The chosen id travels with the form. */}
      <input type="hidden" name={name} value={selectedId} required={required} />

      <div className="relative">
        <button
          ref={triggerRef}
          type="button"
          onClick={() => (open ? setOpen(false) : openMenu())}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby={label ? `${labelId} ${baseId}-value` : undefined}
          aria-describedby={error ? `${baseId}-error` : undefined}
          className={cn(
            "flex min-h-11 items-center justify-between gap-2 text-left",
            controlClasses(error),
          )}
        >
          <span id={`${baseId}-value`} className={cn("truncate", selected ? "text-foreground" : "text-muted")}>
            {selected ? selected.name : placeholder}
          </span>
          <Icon name="chevron" className="size-4 shrink-0 text-muted" />
        </button>

        {open ? (
          <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-md border border-border-strong bg-surface shadow-xl">
            <div className="flex items-center gap-2 border-b border-border px-3">
              <Icon name="search" className="size-4.5 shrink-0 text-muted" />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={filtered[active] ? `${baseId}-opt-${active}` : undefined}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder={placeholder}
                className="min-h-11 w-full bg-transparent text-base text-foreground placeholder:text-muted focus:outline-none"
              />
            </div>

            <ul ref={listRef} id={listId} role="listbox" aria-labelledby={label ? labelId : undefined} className="max-h-64 overflow-y-auto py-1">
              {filtered.length === 0 ? (
                <li className="px-3 py-2.5 text-sm text-muted">No matches for “{query}”.</li>
              ) : (
                filtered.map((opt, i) => {
                  const isActive = i === active;
                  const isSelected = opt.id === selectedId;
                  return (
                    <li
                      key={opt.id}
                      id={`${baseId}-opt-${i}`}
                      data-index={i}
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => choose(opt)}
                      className={cn(
                        "flex cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-base text-foreground",
                        isActive && "bg-selected",
                      )}
                    >
                      <span className="min-w-0 break-words"><Match name={opt.name} query={query} /></span>
                      {isSelected ? <Icon name="check" className="size-4.5 shrink-0 text-primary" /> : null}
                    </li>
                  );
                })
              )}
              {truncated ? (
                <li className="px-3 py-2 text-xs text-muted">Showing the first {RENDER_CAP}. Keep typing to narrow it down.</li>
              ) : null}
            </ul>
          </div>
        ) : null}
      </div>

      <FieldNote id={baseId} error={error} />
    </div>
  );
}
