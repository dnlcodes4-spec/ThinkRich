import { cn } from "@/lib/cn";

// The movement's community chat links (CR-0012). One source of truth for the URLs
// so every surface that promotes them stays in step. Rendered in the app shell so
// it appears on every dashboard and in the members app.
const TELEGRAM = "https://t.me/+RN9Fxs0-4WBmNDdk";
const WHATSAPP = "https://chat.whatsapp.com/Cmkg0QWIJtiExqVrj0rDzA";

const button =
  "flex min-h-12 flex-1 items-center justify-center rounded-md border border-border-strong bg-surface px-2 text-base font-medium text-foreground transition-colors hover:bg-selected focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-8 lg:text-sm";

export function CommunityLinks({ className }: { className?: string }) {
  return (
    <section aria-label="Community" className={cn("flex flex-col gap-2", className)}>
      <h2 className="text-sm font-semibold text-muted">Community</h2>
      <div className="flex gap-3 lg:gap-2">
        <a href={TELEGRAM} target="_blank" rel="noopener noreferrer" className={button}>
          Telegram
        </a>
        <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className={button}>
          WhatsApp
        </a>
      </div>
    </section>
  );
}
