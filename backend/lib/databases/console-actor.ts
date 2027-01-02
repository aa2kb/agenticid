import { consoleActor as findAgentActor } from "../drive/console-actor";
import type { Actor } from "../keys/actor";

/** The agent the person acts as, plus the person themself, so grants to them apply too. */
export async function consoleActor(
  orgId: string | null,
  slug: string | undefined,
  userId: string,
): Promise<Actor> {
  const actor = await findAgentActor(orgId, slug);
  return { ...actor, userId };
}
