import { Badge } from "@/components/reui/badge";
import type { AgentEntry } from "@/lib/console/types";

const STATUS = {
  active: { label: "Active", variant: "success-light" },
  suspended: { label: "Suspended", variant: "warning-light" },
  deactivated: { label: "Deactivated", variant: "destructive-light" },
} as const;

export function StatusBadge({ status }: { status: AgentEntry["status"] }) {
  return <Badge variant={STATUS[status].variant}>{STATUS[status].label}</Badge>;
}
