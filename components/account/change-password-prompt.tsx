"use client";

import { useActionState, useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modal, ModalActions } from "@/components/ui/modal";
import { PasswordInput } from "@/components/ui/password-input";
import { FormError } from "@/components/ui/form-error";
import { useActionFeedback } from "@/components/ui/use-action-feedback";
import { changePassword, type ChangePasswordState } from "@/app/app/account/actions";

const initial: ChangePasswordState = { status: "idle" };
const DISMISS_KEY = "tr:password-prompt-dismissed";
const DISMISS_EVENT = "tr:password-prompt-dismissed";

// The dismissal lives in sessionStorage, which is external state, so it is read
// through useSyncExternalStore rather than an effect + setState (same approach as
// the theme toggle). Hidden during SSR so the server and first paint agree.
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
 * Shown when someone is still signed in with the temporary password we generated
 * for them. Deliberately dismissible: locking a member out of the app because
 * they cannot think of a password would be worse than the nudge. "Not now" only
 * lasts the browser session, so it returns on their next sign-in until changed.
 */
export function ChangePasswordPrompt() {
  const router = useRouter();
  const [state, action, pending] = useActionState(changePassword, initial);
  // This modal shows its own success view then refreshes, so suppress the toast.
  const { error } = useActionFeedback(state, { artifact: true });
  const dismissed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const done = state.status === "success";

  // Once the password is changed the server flag is cleared, so re-render the
  // shell to pick that up and drop the prompt for good.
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
    <Modal onClose={dismiss} busy={pending} title="Set your own password" description="You signed in with a temporary one. Choose a password you will remember.">
      {done ? (
        <p role="status" className="mt-5 text-base font-semibold text-success">
          {state.message}
        </p>
      ) : (
        <form action={action} noValidate className="mt-5 flex flex-col gap-4">
          <PasswordInput
            label="New password"
            name="password"
            autoComplete="new-password"
            required
            hint="At least 8 characters."
            error={state.fieldErrors?.password}
          />
          <PasswordInput
            label="Type it again"
            name="confirm"
            autoComplete="new-password"
            required
            error={state.fieldErrors?.confirm}
          />

          <FormError message={error} />
          <ModalActions apart={false}>
            <Button variant="secondary" disabled={pending} onClick={dismiss}>
              Not now
            </Button>
            <Button type="submit" loading={pending}>
              Save password
            </Button>
          </ModalActions>
        </form>
      )}
    </Modal>
  );
}
