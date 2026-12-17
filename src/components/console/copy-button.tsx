import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckTickCircleIcon as CheckIcon } from "@/components/icons";
import { CopyIcon } from "@/components/icons";

/** Copies a value and shows a tick for a moment; the button keeps its size. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <Button variant="ghost" size="icon-sm" aria-label={copied ? "Copied" : label} onClick={() => void copy()}>
      {copied ? <CheckIcon /> : <CopyIcon />}
    </Button>
  );
}
