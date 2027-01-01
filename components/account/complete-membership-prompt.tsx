"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Button, buttonClasses } from "@/components/ui/button";
import { Modal, ModalActions } from "@/components/ui/modal";

// Shown when a staff account (any non-member role) has no membership record yet
// (CR-0014). Everyone is a member of the movement; this nudges staff to complete
// their own membership so they get a number and a card. Dismissible for the
// browser session ("Not now"), so it returns on the next sign-in until completed.
// The actual form lives on /app/account/membership (it needs a geo picker), so
// this is a lightweight CTA rather than an inline form.
const DISMISS_KEY = "tr:membership-prompt-dismissed";
const DISMISS_EVENT = "tr:membership-prompt-dismissed";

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

export function CompleteMembershipPrompt() {
  const dismissed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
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
    <Modal
      onClose={dismiss}
      title="Complete your membership"
      description="You are a member too. Add your details to get your own number and card. It takes about a minute."
    >
      <ModalActions>
        <Button variant="secondary" onClick={dismiss}>
          Not now
        </Button>
        <Link href="/app/account/membership" onClick={dismiss} className={buttonClasses()}>
          Complete membership
        </Link>
      </ModalActions>
    </Modal>
  );
}
