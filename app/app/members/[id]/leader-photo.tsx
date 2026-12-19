"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { useActionFeedback } from "@/components/ui/use-action-feedback";
import { uploadMemberPhotoByLeader, type LeaderPhotoState } from "../detail-actions";

const initial: LeaderPhotoState = { status: "idle" };

export function LeaderPhotoUpload({ memberId, currentUrl }: { memberId: string; currentUrl: string | null }) {
  const [instance, setInstance] = useState(0);
  return <Inner key={instance} memberId={memberId} currentUrl={currentUrl} onReset={() => setInstance((i) => i + 1)} />;
}

function Inner({ memberId, currentUrl, onReset }: { memberId: string; currentUrl: string | null; onReset: () => void }) {
  const [state, action, pending] = useActionState(uploadMemberPhotoByLeader, initial);
  const [preview, setPreview] = useState<string | null>(null);
  const { error } = useActionFeedback(state, { successMessage: "Photo updated." });
  const shown = preview ?? currentUrl;

  if (state.status === "success") {
    return (
      <div className="flex flex-col gap-3">
        <Frame>
          {currentUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={currentUrl} alt="Passport photo" className="h-full w-full object-cover" />
          ) : null}
        </Frame>
        <p className="text-xs text-accent">Photo updated.</p>
        <Button variant="secondary" onClick={onReset} className="w-40">
          Replace photo
        </Button>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="member_id" value={memberId} />
      <Frame>
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt="Passport photo" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center px-2 text-center text-xs text-muted">No photo yet</div>
        )}
      </Frame>
      <input
        type="file"
        name="photo"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          setPreview(f ? URL.createObjectURL(f) : null);
        }}
        className="block w-full text-xs text-muted sm:w-40 file:mr-3 file:min-h-11 file:rounded-md file:border file:border-solid file:border-ring file:bg-primary/8 file:px-4 file:text-sm file:font-semibold file:text-foreground hover:file:bg-primary/15"
      />
      <FormError message={error} />
      <Button type="submit" loading={pending} disabled={!preview} className="w-40">
        Save photo
      </Button>
    </form>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="aspect-3/4 w-40 overflow-hidden rounded-card border border-border bg-surface-muted">{children}</div>
  );
}
