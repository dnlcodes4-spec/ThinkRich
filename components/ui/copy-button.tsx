"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "./button";
import { useToast } from "./toast";

/** Copies a short code. It never says copied when the browser refused. */
export function CopyButton({ value, what }: { value: string; what: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { toast } = useToast();
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      timer.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      toast(`Could not copy. Select the ${what} and copy it by hand.`, "error");
    }
  }

  return (
    <>
      <Button variant="secondary" size="sm" className="shrink-0" aria-label={`${copied ? "Copied" : "Copy"} ${what}`} onClick={copy}>
        {copied ? "Copied" : "Copy"}
      </Button>
      <span role="status" className="sr-only">
        {copied ? `Copied ${what}.` : ""}
      </span>
    </>
  );
}
