"use client";

import { useActionState, useState } from "react";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Modal, ModalActions } from "@/components/ui/modal";
import { PARTNER_KIND_LABELS, type PartnerKind } from "@/lib/partners";
import { moveMember, type MoveState } from "./move-actions";
import { Section } from "./section";

const initial: MoveState = { status: "idle" };

type PartnerOption = { id: string; name: string; kind: PartnerKind };
type Props = {
  memberId: string;
  name: string;
  currentPartnerId: string | null;
  partners: PartnerOption[];
};

// Super-admin only. Moves this voter into another organisation (or the core
// movement), reissuing their membership number there. The work and the audit
// row live in the move_member_to_partition RPC (migration 0056).
export function MoveMember(props: Props) {
  const [open, setOpen] = useState(false);
  const destinations = props.partners.filter((p) => p.id !== props.currentPartnerId);
  // Nowhere to move to (no other active partner, and already core).
  if (destinations.length === 0 && props.currentPartnerId === null && !open) return null;

  return (
    <>
      <Section
        title="Organisation"
        text="Move them to another organisation. They get a new membership number there."
        action={
          <Button variant="secondary" onClick={() => setOpen(true)}>
            Move
          </Button>
        }
      />
      {open ? <MoveModal {...props} partners={destinations} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function MoveModal({ memberId, name, currentPartnerId, partners, onClose }: Props & { onClose: () => void }) {
  const [state, action, pending] = useActionState(moveMember, initial);
  const [target, setTarget] = useState("");

  if (state.status === "success") {
    return (
      <Modal onClose={onClose} title={`${name} was moved`} description="Their new membership number:">
        <p className="mt-2 font-mono text-lg font-semibold text-foreground">{state.newNumber}</p>
        <ModalActions>
          <Button onClick={onClose}>Done</Button>
        </ModalActions>
      </Modal>
    );
  }
  return (
    <Modal
      onClose={onClose}
      busy={pending}
      title={`Move ${name}`}
      description="They get a new membership number in the organisation you choose. Their digital card updates on its own, a printed card becomes out of date, and they sign in as before."
    >
      <form action={action} noValidate className="mt-5 flex flex-col gap-4">
        <input type="hidden" name="member_id" value={memberId} />
        <Select
          label="Move to"
          name="target"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          error={state.status === "error" ? state.message : undefined}
        >
          <option value="" disabled>
            Choose an organisation
          </option>
          {currentPartnerId !== null ? <option value="core">The core movement</option> : null}
          {partners.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({PARTNER_KIND_LABELS[p.kind]})
            </option>
          ))}
        </Select>
        <ModalActions apart={false}>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            Move them
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
