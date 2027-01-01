import type { Who } from "../databases/access";
import type { ItemContext } from "../items/context";

/** The agents the asker may search as, in the order they are tried. */
export async function askingAgents(ctx: ItemContext): Promise<Who[]> {
  const ids = await ctx.candidates();
  return ids.map((agentId) => ({
    workspaceId: ctx.workspaceId,
    agentId,
    ...(ctx.userId ? { userId: ctx.userId } : {}),
  }));
}
