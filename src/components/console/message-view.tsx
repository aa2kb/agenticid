import { Link } from "@void/react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { formatSize, formatTime } from "@/lib/console/format";
import type { ScreenHref } from "@/lib/console/links";
import type { Delivery, MessageDetail, MessageFile } from "@/lib/console/types";
import { DownloadDownIcon as FileDownIcon } from "@/components/icons";
import { PaperclipVerticalIcon as PaperClipIcon } from "@/components/icons";
import { CopyButton } from "./copy-button";
import { ResultBadge } from "./result-badge";

type Props = { message: MessageDetail; delivery?: Delivery | null; deliveryHref?: ScreenHref; messageHref?: (messageId: string) => ScreenHref };

function Attachment({ file }: { file: MessageFile }) {
  return (
    <Item variant="outline" size="sm">
      <PaperClipIcon className="size-4" />
      <ItemContent className="min-w-0">
        <ItemTitle className="min-w-0">
          <span className="truncate">{file.filename}</span>
        </ItemTitle>
        <ItemDescription>{formatSize(file.sizeBytes)}</ItemDescription>
      </ItemContent>
      {file.href && (
        <ItemActions>
          <Link href={file.href} reloadDocument className={buttonVariants({ variant: "outline", size: "sm" })}>
            Download
          </Link>
        </ItemActions>
      )}
    </Item>
  );
}

/** One message: who, to whom, when, its text, its files and (when there is one) its webhook result. */
export function MessageView({ message, delivery, deliveryHref, messageHref }: Props) {
  const sent = message.direction === "out";
  const who = (name: string, address: string) => (name ? `${name} <${address}>` : address);
  return (
    <section aria-label="Message" className="flex min-w-0 flex-col gap-4">
      <h2 className="text-lg font-semibold break-words">{message.subject || "(no subject)"}</h2>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-1 text-sm">
        <span className="text-muted-foreground">From</span>
        <span className="break-words">{who(message.fromName, message.fromAddress)}</span>
        <span className="text-muted-foreground">To</span>
        {sent ? (
          <span className="break-words">{message.recipients.map((r) => who(r.name, r.address)).join(", ")}</span>
        ) : (
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate">{message.agent.address}</span>
            <CopyButton value={message.agent.address} label="Copy address" />
          </span>
        )}
        <span className="text-muted-foreground">{sent ? "Sent" : "Received"}</span>
        <span>{formatTime(message.receivedAt)}</span>
        {delivery && deliveryHref && (
          <>
            <span className="text-muted-foreground">Webhook</span>
            <span className="flex items-center gap-2">
              <ResultBadge result={delivery.result} />
              <Link href={deliveryHref} className={buttonVariants({ variant: "link", size: "sm" })}>
                View delivery
              </Link>
            </span>
          </>
        )}
      </div>
      <Separator />
      <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{message.body || "No text content."}</p>
      {message.files.map((file) => (
        <Attachment key={file.id} file={file} />
      ))}
      {messageHref && message.conversation.length > 1 && (
        <nav aria-label="Conversation" className="flex flex-col gap-1">
          <h3 className="text-sm font-medium">Conversation</h3>
          {message.conversation.map((m) => (
            <Item
              key={m.id}
              size="sm"
              variant={m.id === message.id ? "muted" : "outline"}
              render={<Link href={messageHref(m.id)} preserveScroll preserveState aria-current={m.id === message.id ? "true" : undefined} />}
            >
              <ItemContent className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <ItemTitle className="min-w-0">
                    <span className="truncate">{m.direction === "out" ? `${m.agent.name} sent` : `From ${m.fromName || m.fromAddress}`}</span>
                    {m.direction === "out" && <Badge variant="secondary">Sent</Badge>}
                  </ItemTitle>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatTime(m.receivedAt)}</span>
                </div>
              </ItemContent>
            </Item>
          ))}
        </nav>
      )}
      {message.rawHref && (
        <div>
          <Link href={message.rawHref} reloadDocument className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <FileDownIcon />
            Original email
          </Link>
        </div>
      )}
    </section>
  );
}
