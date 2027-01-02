import { apiKeys } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { MemberSession } from "../agents/create-console-agent";
import { notFound } from "../api/not-found";
import { consoleAgent } from "./console-agent";
import { endKey } from "./end-key";
import type { ApiKeyInfo } from "./to-key-info";

/** A workspace admin ends a key of an agent from the console; a key of another agent is a 404. */
export async function revokeConsoleKey(
  session: MemberSession,
  slug: string,
  keyId: string,
): Promise<ApiKeyInfo> {
  const { author, agent } = await consoleAgent(session, slug);
  const [row] = await db
    .select()
    .from(apiKeys)
    .where(
      and(
        eq(apiKeys.workspaceId, author.workspaceId),
        eq(apiKeys.agentId, agent.id),
        eq(apiKeys.id, keyId),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  return endKey(author, row);
}
