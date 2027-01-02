import type { InboxData, MessageDetail } from "@/lib/console/types";

import { SAMPLE_AGENTS, SAMPLE_MESSAGES } from "./data";

const SEARCH_MAX = 100;

function matches(message: MessageDetail, search: string): boolean {
  const text = search.toLowerCase();
  return [message.subject, message.fromName, message.fromAddress].some((part) =>
    part.toLowerCase().includes(text),
  );
}

/** The sample inbox, filtered and selected the way the live one is. */
export function sampleInbox(
  agentSlug: string | undefined,
  messageId?: string,
  search = "",
): InboxData {
  const agents = SAMPLE_AGENTS.map(({ slug, name, address }) => ({ slug, name, address }));
  const agentFilter = agents.find((agent) => agent.slug === agentSlug)?.slug ?? null;
  const text = search.trim().slice(0, SEARCH_MAX);
  const ofAgent = SAMPLE_MESSAGES.filter(
    (message) => agentFilter === null || message.agent.slug === agentFilter,
  );
  return {
    agents,
    agentFilter,
    q: text,
    deliveryOn: true,
    next: null,
    messages: ofAgent.filter((message) => matches(message, text)),
    selected: SAMPLE_MESSAGES.find((message) => message.id === messageId) ?? null,
  };
}
