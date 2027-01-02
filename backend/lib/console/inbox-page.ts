import type { User } from "@schema";

import type { Console, InboxData } from "@/lib/console/types";

import { liveConsole } from "../console";
import { listAgents } from "../inbox/list-agents";
import { listMessages } from "../inbox/list-messages";
import { readMessage } from "../inbox/read-message";
import { searchText } from "../inbox/search-text";
import { workspaceForOrg } from "../workspaces";
import { agentRefs } from "./agent-refs";
import { mailDeliveryOn } from "./mail-delivery-on";

type InboxQuery = {
  agent?: string | undefined;
  message?: string | undefined;
  q?: string | undefined;
};

const emptyInbox = (search: string): InboxData => ({
  agents: [],
  agentFilter: null,
  q: search,
  messages: [],
  next: null,
  selected: null,
  deliveryOn: mailDeliveryOn(),
});

async function inboxOf(workspaceId: string, query: InboxQuery): Promise<InboxData> {
  const inbox = emptyInbox(searchText(query.q));
  const agents = agentRefs(await listAgents(workspaceId));
  const agentFilter = agents.find((agent) => agent.slug === query.agent)?.slug ?? null;
  const page = await listMessages(workspaceId, { agentSlug: agentFilter, q: inbox.q });
  const selected = query.message ? await readMessage(workspaceId, query.message) : null;
  return { ...inbox, agents, agentFilter, ...page, selected };
}

/** Inbox: the messages of one agent or of all, and the one that is open. */
export async function inboxPage(
  user: User,
  orgId: string | null,
  query: InboxQuery,
): Promise<{ console: Console; inbox: InboxData }> {
  const workspace = await workspaceForOrg(orgId);
  const inbox = workspace ? await inboxOf(workspace.id, query) : emptyInbox(searchText(query.q));
  return { console: await liveConsole(user, workspace, inbox.agents), inbox };
}
