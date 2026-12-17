import { Link } from "@void/react";
import { buttonVariants } from "@/components/ui/button";
import { formatTime } from "@/lib/console/format";
import { inboxHref, webhooksHref } from "@/lib/console/links";
import type { Console, Delivery } from "@/lib/console/types";
import { SendPlaneHorizontalIcon as PaperPlaneIcon } from "@/components/icons";
import { ConsoleShell } from "./console-shell";
import { EmptyState } from "./empty-state";
import { GridFrame, type Columns } from "./grid-frame";
import { ResultBadge } from "./result-badge";

type Props = { console: Console; deliveries?: Delivery[]; message?: string | null };

const columns = (console: Console): Columns<Delivery> => [
  { id: "result", header: "Result", size: 110, cell: ({ row }) => <ResultBadge result={row.original.result} /> },
  { id: "http", header: "HTTP", size: 70, cell: ({ row }) => row.original.httpStatus },
  { id: "event", header: "Event", size: 160, cell: ({ row }) => row.original.event },
  {
    id: "message",
    header: "Message",
    size: 280,
    cell: ({ row }) => (
      <Link href={inboxHref(console, { message: row.original.messageId })} className={buttonVariants({ variant: "link", size: "sm" })}>
        {row.original.subject || row.original.messageId}
      </Link>
    ),
  },
  { id: "messageId", header: "Message ID", size: 140, cell: ({ row }) => <span className="font-mono text-xs">{row.original.messageId}</span> },
  { id: "attempt", header: "Attempt", size: 90, cell: ({ row }) => row.original.attempt },
  { id: "time", header: "Time", size: 160, cell: ({ row }) => formatTime(row.original.attemptedAt) },
  { id: "endpoint", header: "Endpoint", size: 280, cell: ({ row }) => <span className="truncate">{row.original.endpoint}</span> },
];

/** Delivery log. Webhook delivery is not built yet, so the console says so instead of showing rows. */
export function WebhooksScreen({ console, deliveries, message }: Props) {
  const showAll = message ? (
    <Link href={webhooksHref(console)} className={buttonVariants({ variant: "outline", size: "sm" })}>
      Show all
    </Link>
  ) : null;
  return (
    <ConsoleShell console={console} section="Webhooks" actions={showAll}>
      {deliveries ? (
        <GridFrame
          columns={columns(console)}
          data={message ? deliveries.filter((d) => d.messageId === message) : deliveries}
          emptyMessage="No deliveries yet"
        />
      ) : (
        <EmptyState Icon={PaperPlaneIcon} title="Webhooks are coming soon" />
      )}
    </ConsoleShell>
  );
}
