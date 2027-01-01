"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Icon } from "@/components/app-shell/icons";
import { Button, buttonClasses } from "@/components/ui/button";
import { StatusPill, type MemberStatus } from "@/components/ui/status-pill";
import { cn } from "@/lib/cn";
import { dayMonth, shortDate } from "@/lib/dates";
import { Decide } from "../members/decide";

export type CorrectionRow = {
  id: string;
  memberId: string;
  name: string;
  number: string;
  place: string;
  /** In words: "Date of birth". */
  field: string;
  /** What is on record. Undefined once decided: it may have changed since. */
  now?: string | null;
  want: string;
  reason: string | null;
  asked: string;
  status: MemberStatus;
  /** They have a login, so the app can tell them. */
  canBeTold: boolean;
};

const BASE = "/app/corrections";
const wide = () => window.matchMedia?.("(min-width: 64rem)").matches ?? true;

/**
 * The requests, and the chosen one beside them. Which one is chosen lives in the
 * address. Everything is already on the page, so choosing asks the server for
 * nothing. A phone has room for one at a time: the list, or the request.
 */
export function Requests({
  rows,
  query,
  top,
  bottom,
  noun,
  waitingFor,
  deciders,
}: {
  rows: CorrectionRow[];
  /** What is on in the address, without the chosen request. */
  query: Record<string, string>;
  /** Heading and filters, and the page links: hidden on a phone while one is open. */
  top: ReactNode;
  bottom: ReactNode;
  noun: string;
  /** Who decides, when it is not this person: "a State Coordinator". */
  waitingFor: string | null;
  /** Everyone who could: "a State Coordinator or above". */
  deciders: string;
}) {
  const asked = useSearchParams().get("id");
  const opened = rows.some((r) => r.id === asked);
  // Once one is decided and leaves the list, the next one takes its place.
  const [index, setIndex] = useState(0);
  const [decision, setDecision] = useState<{ id: string; nth: number }>();
  const chosen = rows.find((r) => r.id === asked) ?? rows[Math.min(index, rows.length - 1)];

  const title = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const pushed = useRef(false);
  const scrolled = useRef(0);

  const address = (id?: string) => {
    const qs = new URLSearchParams(id ? { ...query, id } : query).toString();
    return qs ? `${BASE}?${qs}` : BASE;
  };

  function choose(e: MouseEvent, id: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (wide()) {
      // Beside the list, so Back should leave the page, not step through them.
      window.history.replaceState(null, "", address(id));
      return;
    }
    scrolled.current = window.scrollY;
    pushed.current = true;
    window.history.pushState(null, "", address(id));
  }

  function back() {
    if (pushed.current) window.history.back();
    else window.history.replaceState(null, "", address());
  }

  // On a phone this is a change of screen: start at the top, and come back to
  // the same place in the list. The keyboard goes along.
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (wide()) return;
    window.scrollTo({ top: opened ? 0 : scrolled.current, behavior: "instant" });
    (opened ? title : list).current?.focus({ preventScroll: true });
    if (!opened) pushed.current = false;
  }, [opened]);

  // Move on once the list shows the decision, and only if they are still on that
  // request: they may have opened another, or left, while it was being saved.
  const handled = useRef(0);
  useEffect(() => {
    if (!decision || handled.current === decision.nth) return;
    const row = rows.find((r) => r.id === decision.id);
    if (row?.status === "pending") return;
    handled.current = decision.nth;
    if (wide()) {
      if (asked === decision.id && !row) window.history.replaceState(null, "", address());
      // The button that was pressed is gone. Leave the keyboard alone if it is in use.
      if (document.activeElement === document.body) title.current?.focus({ preventScroll: true });
    } else if (asked === decision.id) back();
  });

  if (!chosen) {
    return (
      <>
        {top}
        {bottom}
      </>
    );
  }

  return (
    <>
      <div className={cn("flex flex-col gap-6", opened && "max-lg:hidden")}>{top}</div>

      <div className="flex items-stretch lg:min-h-110 lg:rounded-card lg:border lg:border-border">
        <ul
          ref={list}
          tabIndex={-1}
          aria-label="Requests"
          className={cn(
            "w-full border-t border-border-strong outline-none lg:w-80 lg:shrink-0 lg:border-t-0 lg:border-r lg:border-border xl:w-100",
            opened && "max-lg:hidden",
          )}
        >
          {rows.map((r, i) => {
            const on = r.id === chosen.id;
            return (
              <li key={r.id} className="border-b border-border">
                <a
                  href={address(r.id)}
                  onClick={(e) => choose(e, r.id)}
                  aria-current={on ? "true" : undefined}
                  className={cn(
                    "flex items-start justify-between gap-3 py-3 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring lg:px-4 lg:hover:bg-selected",
                    i === 0 && "lg:rounded-tl-card",
                    on && "lg:bg-selected",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block text-base font-semibold break-words text-foreground">{r.name}</span>
                    <span className="block text-sm text-muted">
                      {r.field}, {dayMonth(r.asked)}
                    </span>
                  </span>
                  <StatusPill status={r.status} />
                </a>
              </li>
            );
          })}
        </ul>

        <section
          aria-labelledby="request-name"
          className={cn("min-w-0 flex-1 lg:p-6", !opened && "max-lg:hidden")}
        >
          {/* Stays in view beside a long list, under the header. */}
          <div className="flex flex-col gap-6 lg:sticky lg:top-22">
            <Button variant="secondary" size="sm" onClick={back} className="self-start lg:hidden">
              <Icon name="chevron" className="size-4 rotate-90" />
              All requests
            </Button>

            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2
                  ref={title}
                  id="request-name"
                  tabIndex={-1}
                  className="text-2xl font-bold tracking-tight break-words text-foreground outline-none lg:text-xl lg:font-semibold"
                >
                  {chosen.name}
                </h2>
                <p className="mt-1 font-mono text-sm text-muted">{chosen.number}</p>
                {chosen.place ? <p className="text-sm text-muted">{chosen.place}</p> : null}
              </div>
              <Link
                href={`/app/members/${chosen.memberId}`}
                className={buttonClasses({ variant: "secondary", size: "sm", className: "shrink-0" })}
              >
                View {noun}
              </Link>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-foreground">{chosen.field}</h3>
                <StatusPill status={chosen.status} />
              </div>
              <dl className="flex flex-col gap-3 sm:flex-row">
                {chosen.now === undefined ? null : (
                  <Value label="Now" className="border-border">
                    {chosen.now ?? <span className="text-muted">Not on record</span>}
                  </Value>
                )}
                <Value label="Asked for" className="border-primary bg-selected font-semibold ring-1 ring-primary">
                  {chosen.want}
                </Value>
              </dl>
            </div>

            <dl className="flex flex-col gap-3 text-base text-foreground sm:flex-row sm:gap-8">
              <div className="min-w-0 flex-1">
                <dt className="text-sm text-muted">Their reason</dt>
                <dd className="break-words sm:mt-1">{chosen.reason ?? "None given"}</dd>
              </div>
              <div className="sm:w-40 sm:shrink-0">
                <dt className="text-sm text-muted">Asked</dt>
                <dd className="sm:mt-1">{shortDate(chosen.asked)}</dd>
              </div>
            </dl>

            {chosen.status !== "pending" ? null : waitingFor ? (
              <div className="flex items-start gap-3 rounded-md border border-border-strong bg-selected p-4 text-base text-foreground">
                <Icon name="bell" className="size-6 shrink-0 text-primary" />
                <div>
                  <p className="font-semibold">Waiting for {waitingFor}</p>
                  <p>You can see this request, but only {deciders} can apply or decline it.</p>
                </div>
              </div>
            ) : (
              <div className="lg:border-t lg:border-border lg:pt-6">
                <Decide
                  key={chosen.id}
                  id={chosen.id}
                  name={chosen.name}
                  field={chosen.field}
                  canBeTold={chosen.canBeTold}
                  onDone={() => {
                    setIndex(Math.max(0, rows.indexOf(chosen)));
                    setDecision((d) => ({ id: chosen.id, nth: (d?.nth ?? 0) + 1 }));
                  }}
                />
              </div>
            )}
          </div>
        </section>
      </div>

      <div className={cn("flex flex-col", opened && "max-lg:hidden")}>{bottom}</div>
    </>
  );
}

function Value({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  return (
    <div className={cn("min-w-0 flex-1 rounded-md border p-4", className)}>
      <dt className="text-sm font-normal text-muted">{label}</dt>
      <dd className="text-lg break-words text-foreground">{children}</dd>
    </div>
  );
}
