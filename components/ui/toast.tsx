"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/app-shell/icons";

type Variant = "default" | "success" | "error";
type Toast = { id: number; message: string; variant: Variant };

// The card stays white; only the icon carries the colour, beside the words.
const look: Record<Variant, { icon: IconName; className: string }> = {
  default: { icon: "bell", className: "text-primary" },
  success: { icon: "check", className: "text-success" },
  error: { icon: "alert", className: "text-danger" },
};

const ToastContext = createContext<{ toast: (message: string, variant?: Variant) => void } | null>(null);

let counter = 0;

// App-wide transient feedback. Auto-dismiss after a few seconds (errors linger a
// little longer); dismissible. State updates happen in event/timeout callbacks,
// never synchronously in an effect.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const remove = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, variant: Variant = "default") => {
      const id = ++counter;
      setToasts((prev) => [...prev.slice(-2), { id, message, variant }]);
      setTimeout(() => remove(id), variant === "error" ? 7000 : 4000);
    },
    [remove],
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 lg:bottom-4"
        role="region"
        aria-label="Notifications"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.variant === "error" ? "alert" : "status"}
            className="pointer-events-auto flex min-h-12 w-full max-w-md items-center gap-3 rounded-card border border-border-strong bg-surface py-1 pr-1 pl-4 text-base text-foreground shadow-xl"
          >
            <Icon name={look[t.variant].icon} className={`size-5 shrink-0 ${look[t.variant].className}`} />
            <span className="min-w-0 flex-1 py-2">{t.message}</span>
            <button
              type="button"
              onClick={() => remove(t.id)}
              aria-label="Close message"
              className="grid size-11 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <Icon name="close" className="size-4.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// Returns a no-op outside a provider, so components stay safe to render anywhere.
export function useToast() {
  return useContext(ToastContext) ?? { toast: () => {} };
}
