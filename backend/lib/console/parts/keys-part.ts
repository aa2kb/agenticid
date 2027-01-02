import { agents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { inventory } from "../../keys/inventory";
import type { ApiKeyInfo } from "../../keys/to-key-info";
import type { PartInput } from "./part-input";

/** The keys of a workspace, or of the one agent that is named. */
export async function keysPart(
  workspaceId: string,
  { slug, offset }: Pick<PartInput, "slug" | "offset">,
): Promise<ApiKeyInfo[]> {
  if (!slug) return inventory(workspaceId, undefined, offset);
  const [agent] = await db
    .select({ id: agents.id })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.slug, slug)))
    .limit(1);
  return agent ? inventory(workspaceId, agent.id, offset) : [];
}
