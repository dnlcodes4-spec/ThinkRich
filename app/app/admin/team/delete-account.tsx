"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { DeleteModal } from "@/components/ui/delete-modal";
import { FormError } from "@/components/ui/form-error";
import { Modal, ModalActions } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { counted } from "@/lib/home";
import { beforeDelete, deleteAdminAccount, type DeleteCheck } from "./actions";

const data = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  return form;
};

/**
 * Deleting an account for good. Someone who still has voters gets a warning
 * first, where the person deleting says who looks after those voters next
 * (CR-0035). Nothing moves until the name has been typed on the last step.
 */
export function DeleteAccount({
  id,
  name,
  leaving,
  onClose,
}: {
  id: string;
  name: string;
  leaving?: string;
  onClose: () => void;
}) {
  const [check, setCheck] = useState<DeleteCheck>();
  const [chosen, setChosen] = useState("");
  const [missing, setMissing] = useState(false);
  const [sure, setSure] = useState(false);

  useEffect(() => {
    let here = true;
    beforeDelete(data({ profile_id: id }))
      .catch(() => ({ ok: false as const, message: "Could not check this account. Nothing was changed. Try again." }))
      .then((result) => here && setCheck(result));
    return () => {
      here = false;
    };
  }, [id]);

  const nobody = check?.ok && check.held > 0 && check.keepers.length === 0;
  if (!check?.ok || nobody) {
    return (
      <Modal key="check" calm onClose={onClose} title={`Delete ${name}'s account?`}>
        <div className="mt-4">
          {check ? (
            <FormError
              message={
                check.ok
                  ? `${check.voters ? `${name} still has voters` : `Memberships are still registered under ${name}`}, and there is nobody to take them yet. Give someone in the same area or organisation app access first.`
                  : check.message
              }
            />
          ) : (
            <p role="status" className="text-base text-muted">
              Checking whether they still have voters…
            </p>
          )}
        </div>
        <ModalActions>
          <Button variant="secondary" onClick={onClose}>
            {check ? "Close" : "Cancel"}
          </Button>
        </ModalActions>
      </Modal>
    );
  }

  const { voters, held, others, keepers } = check;
  // Their own membership, or voters removed earlier, need no decision: whoever
  // deletes the account keeps the record, when they are allowed to.
  const quiet = voters === 0 && (held === 0 || keepers[0].self);

  if (!quiet && !sure) {
    return (
      // Its own pop-up, not the "checking" one with new words: opening it is what
      // makes a screen reader say the warning.
      <Modal
        key="warning"
        calm
        onClose={onClose}
        title={voters ? `${name} still has ${counted(voters, "voter", "voters")}` : `${name} still has records`}
        description={
          voters
            ? `Deleting this account does not delete ${voters === 1 ? "that voter" : "those voters"}. Choose who looks after them next.`
            : "Someone has to keep the memberships registered under them. Choose who."
        }
      >
        <form
          noValidate
          className="mt-5 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (chosen) setSure(true);
            else setMissing(true);
          }}
        >
          <Select
            label={voters ? "Their voters go to" : "Their records go to"}
            value={chosen}
            error={missing ? "Choose a person first." : undefined}
            hint={
              check.outside
                ? "Some of them live outside your area, so you cannot give them to a leader. Take them yourself, or ask a more senior coordinator to delete this account."
                : check.more
                  ? "Only the first 200 leaders are listed."
                  : undefined
            }
            onChange={(e) => {
              setChosen(e.target.value);
              setMissing(false);
            }}
          >
            <option value="">Choose a person</option>
            {keepers.map((k) => (
              <option key={k.id} value={k.id}>
                {k.self ? `You (${k.name})` : [k.name, k.place].filter(Boolean).join(", ")}
              </option>
            ))}
          </Select>
          <ModalActions apart={false}>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Continue</Button>
          </ModalActions>
        </form>
      </Modal>
    );
  }

  const keeper = held ? (quiet ? keepers[0] : keepers.find((k) => k.id === chosen)) : undefined;
  const to = keeper?.self ? "you" : keeper?.name;
  const moves = !keeper
    ? ""
    : voters
      ? `Their ${counted(voters, "voter moves", "voters move")} to ${to}.`
      : others
        ? `The records of voters removed earlier move to ${to}.`
        : `Their own membership stays, and ${to} will look after it.`;
  return (
    <DeleteModal
      name={name}
      title={`Delete ${name}'s account for good?`}
      description={[
        moves,
        "Their account and sign-in are removed. This cannot be undone. Their past activity stays on record.",
        leaving,
      ]
        .filter(Boolean)
        .join(" ")}
      remove={(typed) => deleteAdminAccount(data({ profile_id: id, confirm_name: typed, keeper: keeper?.id ?? "" }))}
      done={`${name}'s account was deleted.${voters ? ` Their ${counted(voters, "voter", "voters")} moved to ${to}.` : ""}`}
      onClose={onClose}
    />
  );
}
