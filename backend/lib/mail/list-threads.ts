import { messageCursor } from "../inbox/message-cursor";
import type { Actor } from "../keys/actor";
import { groupThreads } from "./group-threads";
import type { ThreadPage } from "./group-threads";
import { summarizeThread } from "./summarize-thread";
import type { ThreadSummary } from "./summarize-thread";

/** A page of the agent's conversations, latest first. */
export async function listThreads(
  actor: Actor,
  { limit, cursor }: ThreadPage,
): Promise<{ threads: ThreadSummary[]; next: string | null }> {
  const groups = await groupThreads(actor, { limit: limit + 1, cursor });
  const page = groups.slice(0, limit);
  const tail = groups.length > limit ? page.at(-1) : undefined;
  return {
    threads: await Promise.all(page.map(async (group) => summarizeThread(actor, group))),
    next: tail ? messageCursor.write({ at: tail.last, id: tail.threadId }) : null,
  };
}
