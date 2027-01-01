"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import { StatusPill } from "@/components/ui/status-pill";
import { everyoneHref, personQuery, splitMatch, type PersonResults } from "@/lib/person-search";
import { Icon } from "./icons";

const WAIT_MS = 250;
const LABEL = "Find a person by name or membership number";

type Answer = { q: string; results?: PersonResults; error?: string };

// What has been typed and what came back. An answer belongs to one query, so a
// slow reply for "Ade" can never be shown under "Adeyemi".
function useSearch() {
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const request = useRef<AbortController>(undefined);

  function stop() {
    clearTimeout(timer.current);
    request.current?.abort();
  }
  useEffect(() => stop, []);

  async function ask(q: string) {
    const controller = new AbortController();
    request.current = controller;
    let next: Answer;
    try {
      const res = await fetch("/app/find", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q }),
        signal: controller.signal,
      });
      // A lapsed session is sent to the sign-in page, which is not an answer.
      if (res.redirected) next = { q, error: "Sign in again to search." };
      else {
        const body = await res.json();
        next = res.ok ? { q, results: body } : { q, error: body.error };
      }
    } catch {
      next = { q, error: "Search is not working right now. Check your connection." };
    }
    if (!controller.signal.aborted) setAnswer(next);
  }

  function type(value: string) {
    setText(value);
    stop();
    const q = personQuery(value);
    if (q) timer.current = setTimeout(() => ask(q), WAIT_MS);
  }
  function clear() {
    stop();
    setText("");
    setAnswer(null);
  }

  const q = personQuery(text);
  return { text, q, answer: q && answer?.q === q ? answer : null, type, clear };
}
type Search = ReturnType<typeof useSearch>;

function Name({ name, q }: { name: string; q: string }) {
  const [before, match, after] = splitMatch(name, q);
  return (
    <span className="block text-base font-semibold text-foreground">
      {before}
      {match ? <mark className="rounded-xs bg-nav-active text-inherit">{match}</mark> : null}
      {after}
    </span>
  );
}

const groupHeading = "px-4 pb-1 pt-4 text-xs font-semibold text-muted";
const resultRow =
  "flex min-h-11 items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-selected focus-visible:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

function Results({ search, onPick }: { search: Search; onPick: () => void }) {
  const { q, answer } = search;
  if (!q) return null;
  if (!answer) return <p className="p-4 text-base text-muted">Searching</p>;
  if (!answer.results) return <p className="p-4 text-base text-danger">{answer.error}</p>;
  const { voters, team } = answer.results;
  if (!voters.length && !team.length) {
    return <p className="p-4 text-base text-muted">No one matches “{q}”. Check the spelling, or use the membership number.</p>;
  }
  return (
    <>
      {voters.length ? (
        <section>
          <h2 className={groupHeading}>Voters</h2>
          {voters.map((v) => (
            <Link key={v.id} href={`/app/members/${v.id}`} onClick={onPick} className={resultRow}>
              <span className="min-w-0">
                <Name name={v.name} q={q} />
                <span className="block text-sm text-muted">{v.place}</span>
                <span className="block text-xs tabular-nums text-muted">{v.number}</span>
              </span>
              <StatusPill status={v.status} className="shrink-0" />
            </Link>
          ))}
        </section>
      ) : null}
      {team.length ? (
        <section className={voters.length ? "border-t border-border" : undefined}>
          <h2 className={groupHeading}>Team</h2>
          {team.map((t) => (
            <Link key={t.id} href={t.href} onClick={onPick} className={resultRow}>
              <span className="min-w-0">
                <Name name={t.name} q={q} />
                <span className="block text-sm text-muted">{t.detail}</span>
              </span>
            </Link>
          ))}
        </section>
      ) : null}
      {voters.length ? (
        <div className="border-t border-border bg-surface-muted px-4 py-3">
          <Link
            href={everyoneHref(q)}
            onClick={onPick}
            className="flex min-h-11 items-center justify-center rounded-md border border-border-strong bg-surface px-4 text-center text-sm font-medium text-foreground transition-colors hover:bg-selected focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-10"
          >
            See everyone matching “{q}”
          </Link>
        </div>
      ) : null}
    </>
  );
}

/** Says the outcome aloud; the visible list is not announced on its own. */
function Announce({ search: { answer } }: { search: Search }) {
  const n = answer?.results ? answer.results.voters.length + answer.results.team.length : 0;
  const text = !answer ? "" : (answer.error ?? (n ? `${n} shown` : "No one found"));
  return (
    <p role="status" className="sr-only">
      {text}
    </p>
  );
}

// Up and Down move between the box and the results. Tab works as usual.
function onArrows(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const stops = [...e.currentTarget.querySelectorAll<HTMLElement>("input, [data-results] a")];
  const at = stops.indexOf(document.activeElement as HTMLElement);
  const next = stops[at + (e.key === "ArrowDown" ? 1 : -1)];
  if (!next) return;
  e.preventDefault();
  next.focus();
}

const box =
  "flex items-center gap-3 rounded-md border border-control bg-surface px-3 text-muted focus-within:outline-2 focus-within:-outline-offset-1 focus-within:outline-primary";
const field =
  "min-w-0 flex-1 text-ellipsis bg-transparent text-foreground outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden";

/**
 * Find a person from any page: a box in the header from tablet up, and a full
 * screen behind an icon on a phone. Enter opens the full list, filtered.
 */
export function PersonSearch() {
  const search = useSearch();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const panelId = useId();

  function done() {
    setOpen(false);
    dialog.current?.close();
    search.clear();
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!search.q) return;
    router.push(everyoneHref(search.q));
    done();
  }

  return (
    <>
      <div
        className="relative hidden min-w-0 flex-1 md:block lg:max-w-115 lg:flex-[2_1_0%]"
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) {
            e.preventDefault();
            setOpen(false);
            input.current?.focus();
          } else onArrows(e);
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
      >
        <form role="search" onSubmit={submit} className={cn(box, "h-11 lg:h-10")}>
          <Icon name="search" className="size-4.5 shrink-0" />
          <input
            ref={input}
            type="search"
            aria-label={LABEL}
            aria-controls={panelId}
            placeholder={LABEL}
            autoComplete="off"
            value={search.text}
            onChange={(e) => {
              search.type(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            className={cn(field, "text-sm")}
          />
        </form>
        <div
          id={panelId}
          data-results
          // Keeps focus in the box when someone clicks between results.
          onMouseDown={(e) => e.preventDefault()}
          hidden={!open || !search.q}
          className="absolute inset-x-0 top-full z-50 mt-2 max-h-[70svh] overflow-y-auto rounded-lg border border-control bg-surface shadow-lg"
        >
          {open ? <Results search={search} onPick={done} /> : null}
        </div>
        {open ? <Announce search={search} /> : null}
      </div>

      <button
        type="button"
        aria-label="Find a person"
        onClick={() => {
          setFullScreen(true);
          dialog.current?.showModal();
        }}
        className="ml-auto grid size-11 shrink-0 place-items-center rounded-md text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:hidden"
      >
        <Icon name="search" className="size-5.5" />
      </button>
      <dialog
        ref={dialog}
        aria-label="Find a person"
        onClose={() => {
          setFullScreen(false);
          search.clear();
        }}
        onKeyDown={(e) => {
          // Chrome spends the first Escape on clearing a search box.
          if (e.key === "Escape") {
            e.preventDefault();
            done();
          } else onArrows(e);
        }}
        className="m-0 h-dvh max-h-none w-full max-w-none flex-col bg-surface text-foreground open:flex md:hidden"
      >
        <div className="flex shrink-0 items-center gap-1 border-b border-border py-2 pl-2 pr-4">
          <button
            type="button"
            aria-label="Close search"
            onClick={done}
            className="grid size-11 shrink-0 place-items-center rounded-md focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Icon name="close" className="size-5.5" />
          </button>
          <form role="search" onSubmit={submit} className={cn(box, "h-12 min-w-0 flex-1")}>
            <Icon name="search" className="size-5 shrink-0" />
            <input
              type="search"
              aria-label={LABEL}
              placeholder="Name or membership number"
              autoComplete="off"
              autoFocus
              value={search.text}
              onChange={(e) => search.type(e.target.value)}
              className={cn(field, "text-base")}
            />
          </form>
        </div>
        <div data-results className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
          {!fullScreen ? null : search.q ? (
            <Results search={search} onPick={done} />
          ) : (
            <p className="p-4 text-base text-muted">Type at least two letters of a name, or part of a membership number.</p>
          )}
        </div>
        {fullScreen ? <Announce search={search} /> : null}
      </dialog>
    </>
  );
}
