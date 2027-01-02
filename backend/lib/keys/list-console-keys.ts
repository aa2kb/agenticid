import type { MemberSession } from "../agents/create-console-agent";
import { consoleAgent } from "./console-agent";
import { inventory } from "./inventory";
import type { ApiKeyInfo } from "./to-key-info";

/** An agent's keys, for a workspace admin in the console. */
export async function listConsoleKeys(session: MemberSession, slug: string): Promise<ApiKeyInfo[]> {
  const { author, agent } = await consoleAgent(session, slug);
  return inventory(author.workspaceId, agent.id);
}
