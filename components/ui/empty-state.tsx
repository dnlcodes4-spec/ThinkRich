import { Icon, type IconName } from "@/components/app-shell/icons";

// The one empty-state block for the dashboard: what happened in plain words,
// then one clear next step. No decorative illustration (authentic-design.md).
export function EmptyState({
  title,
  description,
  icon = "find",
  action,
}: {
  title: string;
  description?: string;
  icon?: IconName;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-card border border-border px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-selected text-primary">
        <Icon name={icon} className="size-6" />
      </span>
      <p className="mt-4 text-lg font-semibold text-foreground">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-base text-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
