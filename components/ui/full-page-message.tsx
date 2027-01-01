import type { ReactNode } from "react";

// A whole page that only has one thing to say: it did not load, or it is not
// there. Same look as public/offline.html, which cannot share this code because
// it has to work with no connection.

const drawings = {
  broken: (
    <svg aria-hidden="true" width="176" height="176" viewBox="0 0 176 176" fill="none" strokeLinecap="round" strokeWidth="10">
      <path d="M88 9a79 79 0 1 1-75 54" stroke="var(--graphic-soft)" />
      <path d="M88 35a53 53 0 1 1-53 53" stroke="var(--graphic)" />
      <path d="M88 62v32" stroke="var(--primary)" strokeWidth="12" />
      <circle cx="88" cy="116" r="8" fill="var(--primary)" />
    </svg>
  ),
  missing: (
    <svg aria-hidden="true" width="192" height="176" viewBox="0 0 192 176" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="10">
      <path d="M50 128c-26 4-44 11-44 19 0 13 40 24 90 24s90-11 90-24c0-8-18-15-44-19" stroke="var(--graphic-soft)" />
      <path d="M70 126c-16 3-26 8-26 14 0 8 23 14 52 14s52-6 52-14c0-6-10-11-26-14" stroke="var(--graphic)" />
      <path d="M96 138c26-30 44-50 44-76a44 44 0 1 0-88 0c0 26 18 46 44 76Z" fill="var(--surface)" stroke="var(--primary)" />
      <path d="M82 54a14 14 0 1 1 20 13c-4 2-6 5-6 9" stroke="var(--primary)" strokeWidth="8" />
      <circle cx="96" cy="92" r="5" fill="var(--primary)" />
    </svg>
  ),
};

export function FullPageMessage({
  drawing,
  title,
  children,
  actions,
  note,
}: {
  drawing: keyof typeof drawings;
  title: string;
  children: ReactNode;
  /** One or two buttons, the main one first. */
  actions: ReactNode;
  note?: ReactNode;
}) {
  return (
    <main className="flex w-full flex-1 flex-col items-center justify-center gap-10 px-6 pt-6 pb-8 text-center sm:pt-12 sm:pb-24">
      {drawings[drawing]}
      <div className="max-w-80 sm:max-w-120">
        <h1 className="text-3xl font-semibold tracking-tight text-balance text-foreground">{title}</h1>
        <p className="mt-3 text-base text-muted">{children}</p>
      </div>
      <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">{actions}</div>
      {note ? <p className="text-sm text-muted">{note}</p> : null}
    </main>
  );
}
