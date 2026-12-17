import { Badge } from "@/components/reui/badge";
import type { Delivery } from "@/lib/console/types";

const RESULTS = {
  delivered: { label: "Delivered", variant: "success-light" },
  retrying: { label: "Retrying", variant: "warning-light" },
  failed: { label: "Failed", variant: "destructive-light" },
} as const;

/** A webhook result, always with its words (never colour alone). */
export function ResultBadge({ result }: { result: Delivery["result"] }) {
  const { label, variant } = RESULTS[result];
  return <Badge variant={variant}>{label}</Badge>;
}
