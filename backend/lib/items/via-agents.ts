import { notFound } from "../api/not-found";
import type { ItemContext } from "./context";
import { isMissing } from "./is-missing";

type ActingAgent = { workspaceId: string; agentId: string; userId?: string };

/** Runs `read` as each candidate agent in turn and keeps the first that gets through. Any other failure stops at once. */
export async function viaAgents<T>(
  ctx: ItemContext,
  read: (who: ActingAgent) => Promise<T>,
): Promise<{ value: T; agentId: string }> {
  const person = ctx.userId ? { userId: ctx.userId } : {};
  for (const agentId of await ctx.candidates()) {
    try {
      const value = await read({ workspaceId: ctx.workspaceId, agentId, ...person });
      return { value, agentId };
    } catch (error) {
      if (!isMissing(error)) throw error;
    }
  }
  throw notFound();
}
