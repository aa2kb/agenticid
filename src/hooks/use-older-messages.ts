import { fetch } from "void/client";
import { useRef, useState } from "react";
import type { InboxData, InboxMessage, MessagePage } from "@/lib/console/types";

type Older = MessagePage & { key: string };

/** The page's messages plus the older ones loaded with "Load more", for the current agent and search only. */
export function useOlderMessages({ messages, next, agentFilter, q }: InboxData) {
  const key = `${agentFilter ?? ""}\n${q}`;
  const [older, setOlder] = useState<Older>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const running = useRef(false);
  const mine = older?.key === key ? older : undefined;
  const shown = new Set(messages.map((m) => m.id));
  const all: InboxMessage[] = mine ? [...messages, ...mine.messages.filter((m) => !shown.has(m.id))] : messages;
  const cursor = mine ? mine.next : next;

  async function loadMore() {
    if (running.current || !cursor) return;
    running.current = true;
    setPending(true);
    setFailed(false);
    const query: Record<string, string> = { before: cursor };
    if (agentFilter) query.agent = agentFilter;
    if (q) query.q = q;
    try {
      const page = (await fetch("/api/messages", { query })) as MessagePage;
      setOlder({ key, messages: [...(mine?.messages ?? []), ...page.messages], next: page.next });
    } catch {
      setFailed(true);
    }
    running.current = false;
    setPending(false);
  }

  return { messages: all, hasMore: Boolean(cursor), loadMore, pending, failed };
}
