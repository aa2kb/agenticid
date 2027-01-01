/**
 * Who is asking about an item. An agent key asks as that one agent. The console's signed-in person asks as themself: planning,
 * teams and mail answer to the person (workspace admin or read-only member), while Databases and Drive answer to an agent the
 * person may act as, so the resolver tries the agent the page already uses first, then the workspace's other active agents,
 * and keeps the first that may open the item. A person can already switch to any of those agents, so this opens nothing new.
 */
import type { Caller } from "../teams/caller";

export type ItemContext = {
  workspaceId: string;
  workspaceSlug: string;
  caller: Caller;
  /** The person (users.id) when the call comes from the console, else null. */
  userId: string | null;
  /** Who a new comment is from: the agent of a key, or the signed-in person. */
  me: { type: "agent" | "member"; id: string };
  console: boolean;
  /** The agent the call acts as first, if any. */
  agentId: string | null;
  /** Active agents to try, in order, for the kinds that are opened as an agent. */
  candidates: () => Promise<string[]>;
};
