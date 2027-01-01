"use client";

import { useActionState, useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modal, ModalActions } from "@/components/ui/modal";
import { VinInput } from "@/components/ui/vin-input";
import { FormError } from "@/components/ui/form-error";
import { useActionFeedback } from "@/components/ui/use-action-feedback";
import { addMyVin, type AddVinState } from "@/app/app/account/actions";

const initial: AddVinState = { status: "idle" };
const DISMISS_KEY = "tr:vin-prompt-dismissed";
const DISMISS_EVENT = "tr:vin-prompt-dismissed";

// Dismissal lives in sessionStorage (external state), read through
// useSyncExternalStore rather than an effect + setState, matching the theme
// toggle and the password prompt. Hidden during SSR so server and first paint agree.
function subscribe(callback: () => void) {
  window.addEventListener(DISMISS_EVENT, callback);
  return () => window.removeEventListener(DISMISS_EVENT, callback);
}
function getSnapshot(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}
function getServerSnapshot(): boolean {
  return true;
}

/**
 * Shown when a staff account (any non-member role) has no voter's card on file.
 * Such an account cannot be `active` (CR-0009), and every RLS check gated on
 * status='active' silently returns nothing for it, so this is how they activate
 * themselves. Dismissible ("Not now"), lasting the browser session, so it returns
 * on the next sign-in until a VIN is supplied.
 */
export function VinPrompt() {
  const router = useRouter();
  const [state, action, pending] = useActionState(addMyVin, initial);
  // Shows its own success view then refreshes, so suppress the toast.
  const { error } = useActionFeedback(state, { artifact: true });
  const dismissed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const done = state.status === "success";

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => router.refresh(), 1200);
    return () => clearTimeout(t);
  }, [done, router]);

  if (dismissed) return null;

  function dismiss() {
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore storage failures (private mode)
    }
    window.dispatchEvent(new Event(DISMISS_EVENT));
  }

  return (
    <Modal onClose={dismiss} busy={pending} title="Add your voter's card number" description="Your account is not fully active without it, and some pages stay empty.">
      {done ? (
        <p role="status" className="mt-5 text-base font-semibold text-success">
          {state.message}
        </p>
      ) : (
        <form action={action} noValidate className="mt-5 flex flex-col gap-4">
          <VinInput error={state.fieldErrors?.vin} />

          <FormError message={error} />
          <ModalActions apart={false}>
            <Button variant="secondary" disabled={pending} onClick={dismiss}>
              Not now
            </Button>
            <Button type="submit" loading={pending}>
              Save
            </Button>
          </ModalActions>
        </form>
      )}
    </Modal>
  );
}
