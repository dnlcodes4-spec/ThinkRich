"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { MAP_HEIGHT, MAP_WIDTH, NIGERIA_STATES } from "@/lib/geo/nigeria-states";
import { cn } from "@/lib/cn";
import { counted, number } from "@/lib/home";

export type StateDatum = {
  id: string;
  /** `states.code`: the join key to the map shapes. */
  code: string;
  /** `states.name`: what people see. */
  name: string;
  members: number;
  leaders: number;
  active: boolean;
};

// One blue, light to navy. The names match the --map-* tokens (globals.css).
const NONE = "var(--map-none)";
const SHADES = ["var(--map-1)", "var(--map-2)", "var(--map-3)", "var(--map-4)", "var(--map-5)"];

/** Shades follow the busiest state, so the scale keeps up as numbers grow. */
function shade(count: number, max: number): string {
  if (count <= 0) return NONE;
  const ratio = count / max;
  return SHADES[ratio > 0.75 ? 4 : ratio > 0.5 ? 3 : ratio > 0.25 ? 2 : ratio > 0.1 ? 1 : 0];
}

const describe = (d: StateDatum) =>
  `${counted(d.members, "person", "people")}, ${counted(d.leaders, "leader", "leaders")}`;

const ON_COMPUTER = 10;
const ON_PHONE = 5;

/**
 * People by state: a map to see where, a table for the numbers. The table is
 * the accessible version and can show every state, so the map is one picture to
 * a screen reader and adds no 37 extra stops for a keyboard.
 */
export function NigeriaMap({ data }: { data: StateDatum[] }) {
  const sorted = [...data].sort((a, b) => b.members - a.members || a.name.localeCompare(b.name));
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [tip, setTip] = useState<{ x: number; y: number; code: string } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);

  // Joined on the state code, never the name: the boundary source spells some
  // names differently.
  const byCode = new Map(data.map((d) => [d.code, d]));
  const max = Math.max(0, ...data.map((d) => d.members));
  const current = (picked && byCode.get(picked)) || sorted[0];
  const currentShape = NIGERIA_STATES.find((s) => s.code === current?.code);
  const hovered = tip ? byCode.get(tip.code) : undefined;

  // States with nobody yet fold into one row until asked for.
  const withPeople = sorted.filter((d) => d.members > 0).length;
  const onComputer = all ? sorted.length : Math.min(ON_COMPUTER, withPeople || ON_PHONE);
  const onPhone = all ? sorted.length : Math.min(ON_PHONE, onComputer);

  return (
    <section
      aria-labelledby="by-state"
      className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)] lg:overflow-hidden lg:rounded-card lg:border lg:border-border"
    >
      <div className="flex flex-col lg:p-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 id="by-state" className="text-lg font-semibold text-foreground">
            People by state
          </h2>
          <Legend className="max-lg:hidden" />
        </div>

        <div ref={wrap} className="relative my-4 lg:my-auto lg:py-4">
          <svg
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            role="img"
            aria-label="Map of Nigeria, darker where more people have joined. The table has the numbers."
            className="mx-auto h-auto w-full max-w-2xl overflow-visible"
            onMouseLeave={() => setTip(null)}
          >
            {NIGERIA_STATES.map((s) => (
              <path
                key={s.code}
                d={s.d}
                data-state={s.code}
                fill={shade(byCode.get(s.code)?.members ?? 0, max)}
                stroke="var(--surface)"
                strokeWidth={1.25}
                className="cursor-pointer hover:opacity-85"
                onClick={() => byCode.has(s.code) && setPicked(s.code)}
                onMouseMove={(e) => {
                  const box = wrap.current?.getBoundingClientRect();
                  if (box) setTip({ x: e.clientX - box.left, y: e.clientY - box.top, code: s.code });
                }}
              />
            ))}
            {/* The chosen state, drawn last so no neighbour covers its edge:
                a navy ring outside a white one, which shows on any shade. */}
            {currentShape && current ? (
              <g className="pointer-events-none" strokeLinejoin="round">
                <path d={currentShape.d} fill="none" stroke="var(--primary)" strokeWidth={7} />
                <path
                  d={currentShape.d}
                  fill={shade(current.members, max)}
                  stroke="var(--surface)"
                  strokeWidth={3}
                />
              </g>
            ) : null}
          </svg>
          {tip && hovered ? (
            <p
              aria-hidden="true"
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+0.75rem)] rounded-md bg-primary px-3 py-2 text-xs whitespace-nowrap text-primary-foreground shadow-lg"
              style={{ left: tip.x, top: tip.y }}
            >
              <span className="font-semibold">{hovered.name}</span>: {describe(hovered)}
            </p>
          ) : null}
        </div>

        <Legend className="pb-4 lg:hidden" />

        {current ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-border py-3 lg:pb-0">
            <p role="status" className="text-sm text-foreground">
              <span className="font-semibold">{current.name}</span>: {describe(current)}.{" "}
              {current.active ? "Open for registration." : "Closed for registration."}
            </p>
            <Link
              href={`/app/members?state=${current.id}`}
              className={buttonClasses({ variant: "secondary", size: "sm", className: "max-sm:w-full" })}
            >
              See voters in {current.name}
            </Link>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col border-border lg:border-l">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">People and leaders in each state</caption>
          <thead>
            <tr className="border-b border-border-strong bg-surface-muted text-xs text-muted">
              <th scope="col" className="px-4 py-3 text-left font-semibold">
                State
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                People
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                Leaders
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {sorted.slice(0, onComputer).map((d, i) => (
              <tr
                key={d.code}
                onClick={() => setPicked(d.code)}
                className={cn(
                  "cursor-pointer border-b border-border",
                  d === current ? "bg-selected" : "hover:bg-surface-muted",
                  i >= onPhone && "max-lg:hidden",
                )}
              >
                <th scope="row" className="p-0 text-left font-semibold">
                  <button
                    type="button"
                    aria-pressed={d === current}
                    className="min-h-12 w-full px-4 text-left text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    {d.name}
                  </button>
                </th>
                <td className="px-4 text-right font-semibold text-foreground">{number(d.members)}</td>
                <td className="px-4 text-right text-foreground">{number(d.leaders)}</td>
              </tr>
            ))}
            <Others states={sorted.slice(onComputer)} className="max-lg:hidden" />
            <Others states={sorted.slice(onPhone)} className="lg:hidden" />
          </tbody>
        </table>
        {all || onPhone < sorted.length ? (
          <div className="pt-4 lg:mt-auto lg:p-4">
            <button
              type="button"
              aria-expanded={all}
              onClick={() => setAll((v) => !v)}
              className={buttonClasses({ variant: "secondary", className: "w-full" })}
            >
              {all ? "See fewer states" : "See all states"}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Others({ states, className }: { states: StateDatum[]; className: string }) {
  if (states.length === 0) return null;
  const sum = (key: "members" | "leaders") => number(states.reduce((n, s) => n + s[key], 0));
  return (
    <tr className={cn("border-b border-border text-muted", className)}>
      <th scope="row" className="h-12 px-4 text-left font-normal">
        {counted(states.length, "other state", "other states")}
      </th>
      <td className="px-4 text-right">{sum("members")}</td>
      <td className="px-4 text-right">{sum("leaders")}</td>
    </tr>
  );
}

function Legend({ className }: { className: string }) {
  const box = (color: string) => <span key={color} className="size-4 rounded-xs" style={{ background: color }} />;
  return (
    <p className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted", className)}>
      <span className="flex items-center gap-2">{box(NONE)}No one yet</span>
      <span className="flex items-center gap-2">
        Fewer
        {SHADES.map(box)}
        More
      </span>
    </p>
  );
}
