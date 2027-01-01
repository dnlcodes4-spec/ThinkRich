"use client";

import { startTransition, useActionState, useEffect, useEffectEvent, useState } from "react";
import { Icon } from "@/components/app-shell/icons";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Modal, ModalActions } from "@/components/ui/modal";
import { useActionFeedback } from "@/components/ui/use-action-feedback";
import { uploadMemberPhotoByLeader, type LeaderPhotoState } from "../detail-actions";

const initial: LeaderPhotoState = { status: "idle" };
type Props = { memberId: string; name: string; currentUrl: string | null };

export function LeaderPhotoUpload({ className, ...props }: Props & { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} className={className}>
        {props.currentUrl ? "Change photo" : "Add photo"}
      </Button>
      {open ? <PhotoModal {...props} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function PhotoModal({ memberId, name, currentUrl, onClose }: Props & { onClose: () => void }) {
  const [state, action, pending] = useActionState(uploadMemberPhotoByLeader, initial);
  const [preview, setPreview] = useState<string | null>(null);
  const { error } = useActionFeedback(state, { successMessage: "Photo updated." });
  const done = useEffectEvent(onClose);
  useEffect(() => {
    if (state.status === "success") done();
  }, [state]);
  // Let go of the picture once it is replaced or the pop-up closes.
  useEffect(() => (preview ? () => URL.revokeObjectURL(preview) : undefined), [preview]);
  const shown = preview ?? currentUrl;

  return (
    <Modal
      onClose={onClose}
      busy={pending}
      title={`Photo of ${name}`}
      description="A clear picture of their face, like a passport photo. JPEG, PNG or WebP, up to 5 MB."
    >
      <form
        // Not `action={…}`: that empties the file box when the upload is refused,
        // while the preview still shows the picture.
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          startTransition(() => action(data));
        }}
        className="mt-5 flex flex-col gap-4"
      >
        <input type="hidden" name="member_id" value={memberId} />
        <div className="flex items-center gap-4">
          <span className="grid aspect-3/4 w-28 shrink-0 place-items-center overflow-hidden rounded-md bg-nav-active text-accent">
            {shown ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shown} alt="" className="size-full object-cover" />
            ) : (
              <Icon name="profile" className="size-10" />
            )}
          </span>
          <input
            type="file"
            name="photo"
            aria-label="Choose a photo"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              setPreview(f ? URL.createObjectURL(f) : null);
            }}
            className="block w-full min-w-0 text-sm text-muted file:mb-2 file:block file:min-h-11 file:rounded-md file:border file:border-solid file:border-border-strong file:bg-surface file:px-4 file:text-sm file:font-medium file:text-foreground hover:file:bg-selected"
          />
        </div>
        <FormError message={error} />
        <ModalActions apart={false}>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending} disabled={!preview}>
            Save photo
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
