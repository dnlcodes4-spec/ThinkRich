/** A short part of the page with one button: beside it, or under it on a phone. */
export function Section({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        <p className="mt-1 text-sm text-muted">{text}</p>
      </div>
      {action}
    </section>
  );
}
