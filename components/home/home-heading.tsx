/** The home page's headline: the one number that matters, then a line on it. */
export function HomeHeading({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: string;
  /** Shown beside the headline on a computer only. */
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-6">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold tracking-tight text-balance text-foreground lg:text-4xl">{title}</h1>
        {sub ? <p className="mt-1 text-base text-muted">{sub}</p> : null}
      </div>
      {action ? <div className="hidden shrink-0 lg:block">{action}</div> : null}
    </div>
  );
}
