"use client";

import { useState, useTransition } from "react";
import { addPollingUnit, type AddUnitState } from "@/app/app/geography/add-unit/actions";
import { addWard, type AddWardState } from "@/app/app/geography/add-ward/actions";
import type { Place } from "@/app/app/members/places";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Modal, ModalActions } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PU_NAME_HINT } from "@/lib/polling-unit";
import { WARD_NAME_HINT } from "@/lib/ward";

/**
 * Adds a ward or polling unit the list is missing, without leaving the form
 * (CR-0018). It is saved for everyone, then chosen for the person adding it.
 */
export function AddPlace({
  level,
  inside,
  onAdded,
  onRefused,
  onClose,
}: {
  level: "ward" | "polling_unit";
  /** The LGA a ward goes in, or the ward a polling unit goes in. */
  inside: string;
  onAdded: (place: Place) => void;
  /** It may be there already, added by someone else since the list loaded. */
  onRefused: () => void;
  onClose: () => void;
}) {
  const ward = level === "ward";
  const what = ward ? "ward" : "polling unit";
  const { toast } = useToast();
  const [problem, setProblem] = useState<AddWardState | AddUnitState>();
  const [pending, start] = useTransition();
  const wrong = problem?.fieldErrors;

  return (
    <Modal
      onClose={onClose}
      busy={pending}
      title={`Add a ${what}`}
      description={`Everyone who chooses a ${what} in this ${ward ? "LGA" : "ward"} will see it.`}
    >
      <form
        noValidate
        className="mt-5 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          data.set(ward ? "lga_id" : "ward_id", inside);
          start(async () => {
            const result = await (ward ? addWard : addPollingUnit)({ status: "idle" }, data).catch(
              () => ({ status: "error" as const, message: `Could not add the ${what}. Please try again.` }),
            );
            if (result.status !== "success" || !("createdId" in result) || !result.createdId) {
              setProblem(result);
              onRefused();
              return;
            }
            toast(result.message ?? "Added.", "success");
            onAdded({ id: result.createdId, name: result.createdName ?? "" });
          });
        }}
      >
        <Input
          label={ward ? "Ward name" : "Polling unit name"}
          name="name"
          autoComplete="off"
          required
          hint={ward ? WARD_NAME_HINT : PU_NAME_HINT}
          error={wrong?.name}
        />
        {ward ? null : (
          <Input
            label="Unit code (optional)"
            name="code"
            inputMode="numeric"
            autoComplete="off"
            hint="The number on the register, like 008."
            error={wrong?.code}
          />
        )}
        {problem?.message && problem.message !== wrong?.name ? <FormError message={problem.message} /> : null}
        <ModalActions apart={false}>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            Add {what}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
