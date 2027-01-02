import type { User } from "@schema";

import type { AgentEntry, Console } from "@/lib/console/types";

import { listConsoleKeys } from "../keys/list-console-keys";
import type { ApiKeyInfo } from "../keys/to-key-info";
import { ADMIN_ROLE } from "../session-claims";
import type { SessionClaims } from "../session-claims";
import { agentsPage } from "./agents-page";

type AgentPage = {
  console: Console;
  agent: AgentEntry | null;
  reports: AgentEntry[];
  /** For team admins only; everyone else gets null and no panel. */
  keys: ApiKeyInfo[] | null;
};

/** One agent of the session's workspace and its direct reports; `agent` is null for an unknown slug. */
export async function agentPage(
  user: User,
  { orgId, orgRole }: Pick<SessionClaims, "orgId" | "orgRole">,
  slug: string,
): Promise<AgentPage> {
  const { console, agents } = await agentsPage(user, orgId);
  const agent = agents.find((entry) => entry.slug === slug) ?? null;
  const keys =
    agent && orgRole === ADMIN_ROLE
      ? await listConsoleKeys({ userId: user.id, orgId, orgRole }, slug)
      : null;
  return { console, agent, reports: agents.filter((entry) => entry.manager?.slug === slug), keys };
}
