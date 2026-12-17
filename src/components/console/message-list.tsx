import { Link } from "@void/react";
import { Badge } from "@/components/ui/badge";
import { Item, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { formatTime } from "@/lib/console/format";
import type { ScreenHref } from "@/lib/console/links";
import type { InboxMessage } from "@/lib/console/types";
import { PaperclipVerticalIcon as PaperClipIcon } from "@/components/icons";

type Props = { messages: InboxMessage[]; selectedId: string | null; hrefFor: (messageId: string) => ScreenHref };

export function MessageList({ messages, selectedId, hrefFor }: Props) {
  return (
    <nav aria-label="Messages" className="flex min-w-0 flex-col gap-1">
      {messages.map((m) => (
        <Item
          key={m.id}
          size="sm"
          variant={m.id === selectedId ? "muted" : "default"}
          render={<Link href={hrefFor(m.id)} preserveScroll preserveState aria-current={m.id === selectedId ? "true" : undefined} />}
        >
          <ItemContent className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <ItemTitle className="min-w-0">
                <span className="truncate">{m.direction === "out" ? `To ${m.toName || m.toAddress}` : m.fromName || m.fromAddress}</span>
              </ItemTitle>
              <span className="shrink-0 text-xs text-muted-foreground">{formatTime(m.receivedAt)}</span>
            </div>
            <ItemDescription className="line-clamp-1">{m.subject || "(no subject)"}</ItemDescription>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {m.direction === "out" && <Badge variant="secondary">Sent</Badge>}
              <span className="truncate">{m.direction === "out" ? `From ${m.agent.name}` : `To ${m.agent.name}`}</span>
              {m.attachmentCount > 0 && (
                <span className="flex shrink-0 items-center gap-1" title={`${m.attachmentCount} attachment${m.attachmentCount === 1 ? "" : "s"}`}>
                  <PaperClipIcon className="size-3" aria-hidden="true" />
                  {m.attachmentCount} {m.attachmentCount === 1 ? "file" : "files"}
                </span>
              )}
            </div>
          </ItemContent>
        </Item>
      ))}
    </nav>
  );
}
