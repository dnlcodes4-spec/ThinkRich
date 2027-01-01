"use client";

import { useActionState, useEffect, useEffectEvent, useState } from "react";
import { Input } from "@/components/ui/input";
import { DateOfBirthInput } from "@/components/ui/date-of-birth-input";
import { Modal, ModalActions } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { useActionFeedback } from "@/components/ui/use-action-feedback";
import { submitChangeRequest, type ChangeReqState } from "./change-request-actions";
import { CHANGE_FIELDS, CHANGE_FIELD_KEYS } from "@/app/app/members/change-request-fields";

const initial: ChangeReqState = { status: "idle" };

export function ChangeRequestForm() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Request a correction
      </Button>
      {open ? <CorrectionModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function CorrectionModal({ onClose }: { onClose: () => void }) {
  // Everything typed is in state: React resets the form after a refused request.
  const [field, setField] = useState<string>(CHANGE_FIELD_KEYS[0]);
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [state, action, pending] = useActionState(submitChangeRequest, initial);
  const { error } = useActionFeedback(state);
  const fe = state.fieldErrors ?? {};
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (state.status === "success") close();
  }, [state]);

  const type = CHANGE_FIELDS[field as keyof typeof CHANGE_FIELDS]?.type ?? "text";

  return (
    <Modal
      onClose={onClose}
      busy={pending}
      title="Request a correction"
      description="A coordinator checks it before anything changes."
    >
      <form action={action} noValidate className="mt-5 flex flex-col gap-4">
        <Select
          label="What is wrong?"
          name="field"
          value={field}
          onChange={(e) => {
            setField(e.target.value);
            setValue("");
          }}
          error={fe.field}
        >
          {CHANGE_FIELD_KEYS.map((k) => (
            <option key={k} value={k}>
              {CHANGE_FIELDS[k].label}
            </option>
          ))}
        </Select>

        {type === "date" ? (
          <DateOfBirthInput name="new_value" label="What should it be?" error={fe.new_value} />
        ) : (
          <Input
            label="What should it be?"
            name="new_value"
            type={type}
            hint={type === "email" ? "Once it is approved, you sign in with this email." : undefined}
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
            error={fe.new_value}
          />
        )}

        <Textarea
          label="Reason (optional)"
          name="reason"
          rows={2}
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />

        {/* A problem with one box is already said under that box. */}
        {fe.field || fe.new_value ? null : <FormError message={error} />}

        <ModalActions apart={false}>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            Send request
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
