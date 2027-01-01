"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { useToast } from "@/components/ui/toast";
import { fieldLabel } from "./change-request-fields";
import { reviewChangeRequest } from "./detail-actions";

type Decision = "approve" | "reject";

/** Apply or decline one correction, and say what happened either way. */
export function Decide({
  id,
  name,
  field,
  canBeTold,
  compact = false,
  onDone,
}: {
  id: string;
  name: string;
  /** What is being corrected, in words: "Email". */
  field: string;
  /** They have a login, so the app can tell them. */
  canBeTold: boolean;
  /** One of several on a page, so neither button is the main one. */
  compact?: boolean;
  onDone?: () => void;
}) {
  const { toast } = useToast();
  const box = useRef<HTMLDivElement>(null);
  const [, start] = useTransition();
  const [deciding, setDeciding] = useState<Decision>();
  const [problem, setProblem] = useState<{ title: string; message: string }>();

  function decide(decision: Decision) {
    const data = new FormData();
    data.set("request_id", id);
    data.set("decision", decision);
    setDeciding(decision);
    setProblem(undefined);
    start(async () => {
      // No answer is not a no: it may have been saved before the connection went.
      const result = await reviewChangeRequest(data).catch(() => null);
      if (!result?.ok) {
        const title = !result ? "Not confirmed" : decision === "approve" ? "Not applied" : "Not declined";
        const message = result?.message ?? "Reload the page to see whether it was saved.";
        setDeciding(undefined);
        setProblem({ title, message });
        // They moved on while it was being checked, so say it where they are now.
        const el = box.current;
        if (!el?.isConnected || el.checkVisibility?.() === false) {
          toast(`${title}: ${field} for ${name}. ${message}`, "error");
        }
        return;
      }
      // The buttons stay off: the page is about to show the decision.
      toast(
        (decision === "approve" ? `${field} updated for ${name}.` : "Declined.") +
          (result.signIn === undefined
            ? ""
            : result.signIn
              ? " They sign in with it from now on."
              : " Their sign-in email could not be changed, so they still use the old one.") +
          (result.told
            ? decision === "reject"
              ? ` ${name} has been told.`
              : ""
            : canBeTold
              ? " The notification to them could not be sent."
              : ""),
        result.signIn === false ? "error" : "success",
      );
      onDone?.();
    });
  }

  const about = <span className="sr-only">: {field} for {name}</span>;
  const size = compact ? "sm" : "md";
  return (
    <div ref={box} className="flex flex-col gap-4">
      {field === fieldLabel("email") && canBeTold ? (
        <p className="text-base text-foreground">
          If you apply this, they sign in with the new email from then on. Check the spelling first.
        </p>
      ) : null}
      {problem ? <FormError title={problem.title} message={problem.message} /> : null}
      <div className={compact ? "flex gap-2 max-sm:*:flex-1" : "flex flex-col gap-3 sm:flex-row sm:items-center"}>
        <Button
          size={size}
          variant={compact ? "secondary" : "primary"}
          loading={deciding === "approve"}
          disabled={deciding !== undefined}
          onClick={() => decide("approve")}
        >
          {compact ? "Apply" : "Apply change"}
          {about}
        </Button>
        <Button
          size={size}
          variant="secondary"
          loading={deciding === "reject"}
          disabled={deciding !== undefined}
          onClick={() => decide("reject")}
        >
          Decline
          {about}
        </Button>
        {compact ? null : (
          <p className="text-sm text-muted">
            {canBeTold ? "They get a notification either way." : "They have no app login, so tell them yourself."}
          </p>
        )}
      </div>
    </div>
  );
}
