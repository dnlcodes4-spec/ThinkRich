"use client";

import { useActionState, useEffect, useEffectEvent, useState } from "react";
import { useRouter } from "next/navigation";
import {
  addMemberEmailAction,
  provisionMemberLoginAction,
  resetMemberLoginPasswordAction,
  type ProvisionState,
} from "./provision-login";
import { Button } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Input } from "@/components/ui/input";
import { Modal, ModalActions } from "@/components/ui/modal";
import { TempPasswordModal } from "@/components/ui/temp-password-modal";

const initial: ProvisionState = { status: "idle" };

// Per-row login control on the roster. For a voter without a login (but with an
// email) it creates one; for a voter who already has a login it can reset the
// password. Either way the one-time temporary password opens in a pop-up (it is
// shown once and never stored, so a reset is the only way to recover a missed one).
export function MemberLoginCell({
  id,
  name,
  hasLogin,
  hasEmail,
}: {
  id: string;
  name: string;
  hasLogin: boolean;
  hasEmail: boolean;
}) {
  const router = useRouter();
  const [issued, setIssued] = useState<ProvisionState>();
  const [adding, setAdding] = useState(false);
  // True between Done and the refreshed list arriving.
  const [created, setCreated] = useState(false);
  const [provState, provAction, provPending] = useActionState(provisionMemberLoginAction, initial);
  const [resetState, resetAction, resetPending] = useActionState(resetMemberLoginPasswordAction, initial);

  // Open the password once per new result. Comparing with the last one seen means
  // Done closes it for good, and a second reset opens it again.
  const [seen, setSeen] = useState({ provState, resetState });
  if (seen.provState !== provState || seen.resetState !== resetState) {
    const latest = seen.provState !== provState ? provState : resetState;
    setSeen({ provState, resetState });
    if (latest.status === "success") setIssued(latest);
  }

  function done() {
    setIssued(undefined);
    if (hasLogin) return;
    // The actions do not refresh the list themselves: that would take the password
    // away before it was copied. Now it is safe to.
    setCreated(true);
    router.refresh();
  }

  let cell;
  if (hasLogin) {
    cell = (
      <form action={resetAction} className="flex flex-col items-start gap-1">
        <input type="hidden" name="member_id" value={id} />
        <ConfirmSubmit
          label="Reset password"
          question={`Reset ${name}'s password?`}
          detail="Their current password stops working straight away. You will get a temporary one to give them."
          confirmLabel="Reset password"
          loading={resetPending}
        />
        <Problem state={resetState} />
      </form>
    );
  } else if (created) {
    cell = <span className="text-sm text-muted">Has login</span>;
  } else if (!hasEmail) {
    // A voter registered before CR-0025 may have no email. Adding one also
    // creates their login.
    cell = (
      <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
        Add email
      </Button>
    );
  } else {
    cell = (
      <form action={provAction} className="flex flex-col items-start gap-1">
        <input type="hidden" name="member_id" value={id} />
        <Button type="submit" variant="secondary" size="sm" loading={provPending}>
          Create login
        </Button>
        <Problem state={provState} />
      </form>
    );
  }

  return (
    <>
      {cell}
      {adding ? (
        <AddEmailModal
          id={id}
          name={name}
          onClose={() => setAdding(false)}
          onSaved={(state) => {
            setAdding(false);
            setIssued(state);
          }}
        />
      ) : null}
      {issued?.tempPassword ? (
        <TempPasswordModal who={name} value={issued.tempPassword} onDone={done} />
      ) : issued ? (
        // The email was saved but the login could not be created.
        <Modal onClose={done} title="Email saved" description={issued.message}>
          <ModalActions>
            <Button onClick={done}>Done</Button>
          </ModalActions>
        </Modal>
      ) : null}
    </>
  );
}

function Problem({ state }: { state: ProvisionState }) {
  if (state.status !== "error" || !state.message) return null;
  return (
    <p role="alert" className="text-sm whitespace-normal text-danger">
      {state.message}
    </p>
  );
}

function AddEmailModal({
  id,
  name,
  onClose,
  onSaved,
}: {
  id: string;
  name: string;
  onClose: () => void;
  onSaved: (state: ProvisionState) => void;
}) {
  const [state, action, pending] = useActionState(addMemberEmailAction, initial);
  const [email, setEmail] = useState("");
  const saved = useEffectEvent(onSaved);
  useEffect(() => {
    if (state.status === "success") saved(state);
  }, [state]);

  return (
    <Modal
      onClose={onClose}
      busy={pending}
      title={`Add an email for ${name}`}
      description="This also creates their app login. You will get a temporary password to give them."
    >
      <form action={action} className="mt-5 flex flex-col gap-4">
        <input type="hidden" name="member_id" value={id} />
        <Input
          label="Email"
          name="email"
          type="email"
          autoComplete="off"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={state.status === "error" ? state.message : undefined}
        />
        <ModalActions apart={false}>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            Save and create login
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
