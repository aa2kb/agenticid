import { agents } from "@schema";
import { and, eq, or } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import type { ItemContext } from "./context";

/** An agent of the workspace by its id or its slug. */
export async function agentRowFor(
  ctx: ItemContext,
  ref: string,
): Promise<{ id: string; slug: string; name: string }> {
  const [agent] = await db
    .select({ id: agents.id, slug: agents.slug, name: agents.displayName })
    .from(agents)
    .where(
      and(eq(agents.workspaceId, ctx.workspaceId), or(eq(agents.id, ref), eq(agents.slug, ref))),
    )
    .limit(1);
  if (!agent) throw notFound();
  return agent;
}
