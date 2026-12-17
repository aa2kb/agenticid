import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckTickCircleIcon as CheckIcon } from "@/components/icons";
import { CopyIcon } from "@/components/icons";

/** Copies an item's permanent link and says so for a moment. */
export function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => {
        void navigator.clipboard.writeText(url).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}{" "}
      {copied ? "Link copied" : "Copy link"}
    </Button>
  );
}
