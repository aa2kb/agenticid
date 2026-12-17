import { Link } from "@void/react";
import { useEffect, useRef } from "react";
import { Alert, AlertDescription } from "@/components/reui/alert";
import { Frame, FramePanel } from "@/components/reui/frame";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useOlderMessages } from "@/hooks/use-older-messages";
import { inboxHref, webhooksHref } from "@/lib/console/links";
import type { Console, Delivery, InboxData } from "@/lib/console/types";
import { ArrowLeftIcon } from "@/components/icons";
import { AlertCircleIcon as ExclamationCircleIcon } from "@/components/icons";
import { EnvelopeIcon as InboxIcon } from "@/components/icons";
import { SearchIcon as MagnifierIcon } from "@/components/icons";
import { ConsoleShell } from "./console-shell";
import { EmptyState } from "./empty-state";
import { ItemLinkButton } from "@/components/items/item-link-button";
import { InboxToolbar } from "./inbox-toolbar";
import { MessageList } from "./message-list";
import { MessageView } from "./message-view";

type Props = { console: Console; inbox: InboxData; delivery?: Delivery | null };

function DeliveryOff() {
  return (
    <Alert variant="info" role="status">
      <ExclamationCircleIcon />
      <AlertDescription>Mail delivery isn't switched on yet. Messages to your agents' addresses will appear here once it is.</AlertDescription>
    </Alert>
  );
}

/** Why the list is empty. With delivery off and no search, the notice above says it all. */
function NoMessages({ console, inbox }: Pick<Props, "console" | "inbox">) {
  if (inbox.q) {
    return (
      <div className="flex flex-col items-center">
        <EmptyState Icon={MagnifierIcon} title="No messages match." />
        <Link href={inboxHref(console, { agent: inbox.agentFilter })} className={buttonVariants({ variant: "outline", size: "sm" })}>
          Clear
        </Link>
      </div>
    );
  }
  return <EmptyState Icon={InboxIcon} title="No messages yet." />;
}

/** A newly opened message starts at its top, also when it was picked far down a long list. */
function usePaneAtTop(messageId: string | undefined) {
  const pane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = pane.current;
    if (!element || !messageId) return;
    element.scrollTop = 0;
    if (element.getBoundingClientRect().top < 0) element.scrollIntoView();
  }, [messageId]);
  return pane;
}

/** Message list beside the reading pane; on a small screen the open message replaces the list, with Back. */
export function InboxScreen({ console, inbox, delivery }: Props) {
  const { selected, agentFilter, q } = inbox;
  const { messages, hasMore, loadMore, pending, failed } = useOlderMessages(inbox);
  const off = console.mode === "live" && !inbox.deliveryOn;
  const listHref = inboxHref(console, { agent: agentFilter, q });
  const pane = usePaneAtTop(selected?.id);
  return (
    <ConsoleShell console={console} section="Inbox">
      <InboxToolbar console={console} inbox={inbox} />
      {off && <DeliveryOff />}
      {(!off || q || messages.length > 0 || selected) && (
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <Frame spacing="sm" className={selected ? "hidden min-w-0 lg:flex" : "min-w-0"}>
            <FramePanel>
              {messages.length ? (
                <div className="flex min-w-0 flex-col gap-2">
                  <MessageList
                    messages={messages}
                    selectedId={selected?.id ?? null}
                    hrefFor={(id) => inboxHref(console, { agent: agentFilter, q, message: id })}
                  />
                  {hasMore && (
                    <Button variant="outline" size="sm" disabled={pending} onClick={() => void loadMore()}>
                      {pending && <Spinner />}
                      Load more
                    </Button>
                  )}
                  {failed && (
                    <p role="alert" className="text-center text-sm text-destructive">
                      Could not load more. Try again.
                    </p>
                  )}
                </div>
              ) : (
                <NoMessages console={console} inbox={inbox} />
              )}
            </FramePanel>
          </Frame>
          {/* Beside a long list the open message stays in view and scrolls on its own. */}
          <div ref={pane} className={`${selected ? "block" : "hidden lg:block"} min-w-0 lg:sticky lg:top-4 lg:max-h-[calc(100svh-2rem)] lg:overflow-y-auto`}>
            <Frame spacing="sm" className="min-w-0">
              <FramePanel>
                {selected ? (
                  <div className="flex min-w-0 flex-col gap-3">
                    <div className="lg:hidden">
                      <Link href={listHref} preserveState className={buttonVariants({ variant: "ghost", size: "sm" })}>
                        <ArrowLeftIcon />
                        Back
                      </Link>
                    </div>
                    <div>
                      <ItemLinkButton itemRef={`message/${selected.id}`} agent={agentFilter} />
                    </div>
                    <MessageView
                      message={selected}
                      delivery={delivery}
                      deliveryHref={delivery ? webhooksHref(console, { message: selected.id }) : undefined}
                      messageHref={(id) => inboxHref(console, { agent: agentFilter, q, message: id })}
                    />
                  </div>
                ) : (
                  <EmptyState Icon={InboxIcon} title="Select a message" />
                )}
              </FramePanel>
            </Frame>
          </div>
        </div>
      )}
    </ConsoleShell>
  );
}
