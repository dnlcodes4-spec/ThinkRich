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
import { useToast } from "@/components/ui/toast";
import { TempPasswordModal } from "@/components/ui/temp-password-modal";

const initial: ProvisionState = { status: "idle" };

// Whether a voter can sign in, and the one thing to do about it. For a voter
// without a login (but with an email) it creates one; for a voter who already has
// a login it can reset the password. Either way the one-time temporary password opens in a pop-up (it is
// shown once and never stored, so a reset is the only way to recover a missed one).
export function MemberLoginCell({
  id,
  name,
  hasLogin,
  hasEmail,
  removed = false,
}: {
  id: string;
  name: string;
  hasLogin: boolean;
  hasEmail: boolean;
  /** Removed from the movement: nothing to offer. */
  removed?: boolean;
}) {
  const router = useRouter();
  const [issued, setIssued] = useState<ProvisionState>();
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
    const made = !!issued?.tempPassword;
    setIssued(undefined);
    if (hasLogin) return;
    // The actions do not refresh the list themselves: that would take the password
    // away before it was copied. Now it is safe to.
    // An email can be saved without a login: then the list offers to create one.
    if (made) setCreated(true);
    router.refresh();
  }

  const forWhom = <span className="sr-only"> for {name}</span>;
  let words = "No login yet";
  let control = null;
  let problem = null;
  if (hasLogin) {
    words = "Has login";
    control = (
      <form action={resetAction}>
        <input type="hidden" name="member_id" value={id} />
        <ConfirmSubmit
          label="Reset password"
          about={name}
          question={`Reset ${name}'s password?`}
          detail="Their current password stops working straight away. You will get a temporary one to give them."
          confirmLabel="Reset password"
          loading={resetPending}
        />
      </form>
    );
    problem = <Problem state={resetState} />;
  } else if (created) {
    words = "Has login";
  } else if (removed) {
    words = "No login";
  } else if (!hasEmail) {
    // A voter registered before CR-0025 may have no email. Adding one also
    // creates their login.
    words = "No email";
    control = <AddEmail id={id} name={name} onSaved={setIssued} />;
  } else {
    control = (
      <form action={provAction}>
        <input type="hidden" name="member_id" value={id} />
        <Button type="submit" variant="secondary" size="sm" loading={provPending}>
          Create login{forWhom}
        </Button>
      </form>
    );
    problem = <Problem state={provState} />;
  }

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className={words === "Has login" ? "text-foreground" : "text-muted"}>{words}</span>
        {control}
      </div>
      {problem}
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

/** Adds a missing email. Without `onSaved` it says what happened by itself. */
export function AddEmail({
  id,
  name,
  hasLogin = false,
  onSaved,
}: {
  id: string;
  name: string;
  /** They sign in already, so no login is made. */
  hasLogin?: boolean;
  onSaved?: (state: ProvisionState) => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
        Add email<span className="sr-only"> for {name}</span>
      </Button>
      {adding ? (
        <AddEmailModal
          id={id}
          name={name}
          hasLogin={hasLogin}
          onClose={() => setAdding(false)}
          onSaved={(state) => {
            setAdding(false);
            if (onSaved) return onSaved(state);
            toast(state.message ?? "Email saved.", "success");
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

function AddEmailModal({
  id,
  name,
  hasLogin,
  onClose,
  onSaved,
}: {
  id: string;
  name: string;
  hasLogin: boolean;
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
      description={
        hasLogin
          ? "They can sign in already, and that does not change."
          : "This also creates their app login. You will get a temporary password to give them."
      }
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
            {hasLogin ? "Save email" : "Save and create login"}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
