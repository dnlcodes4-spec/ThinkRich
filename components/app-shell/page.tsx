/** The column for pages with a side menu. Lines up with the header. */
export function PageMain({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
  );
}

/** A page's name, a line on what is in it, and its one side action. */
export function PageHeading({
  title,
  sub,
  action,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  /** Shown beside the title on a computer only. */
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-6">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold tracking-tight text-balance break-words text-foreground">{title}</h1>
        {sub ? <p className="mt-1 text-base text-muted">{sub}</p> : null}
      </div>
      {action ? <div className="hidden shrink-0 lg:block">{action}</div> : null}
    </div>
  );
}
