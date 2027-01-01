"use client";

import { useState, useTransition } from "react";
import { Button } from "./button";
import { Input } from "./input";
import { Modal, ModalActions } from "./modal";
import { useToast } from "./toast";

const same = (s: string) => s.trim().toLowerCase();

/**
 * Deleting someone for good: they type the person's full name first. That only
 * guards against slips. Who may delete, and when, is decided by the action and
 * the database, whose refusal shows under the box.
 */
export function DeleteModal({
  name,
  title,
  description,
  remove,
  done,
  onClose,
}: {
  name: string;
  title: string;
  description: string;
  remove: (typed: string) => Promise<{ ok: boolean; message?: string }>;
  /** Said once it has happened. */
  done: string;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startDelete] = useTransition();

  return (
    <Modal onClose={onClose} busy={pending} title={title} description={description}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (same(typed) !== same(name)) {
            setError("The name you typed does not match. Nothing was deleted.");
            return;
          }
          startDelete(async () => {
            const result = await remove(typed);
            if (!result.ok) {
              setError(result.message);
              return;
            }
            toast(done, "success");
            onClose();
          });
        }}
        className="mt-5 flex flex-col gap-4"
      >
        <Input
          label="Type their full name to confirm"
          name="confirm_name"
          autoComplete="off"
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setError(undefined);
          }}
          error={error}
        />
        <ModalActions apart={false}>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={pending}>
            Delete for good
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
