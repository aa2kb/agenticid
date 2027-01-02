/** An agent's own mail: every query filters on the key's workspace and agent, so another agent's id, or one of another workspace, is simply not found. */
import { messages } from "@schema";
import { desc } from "void/db";

import { messageCursor } from "../inbox/message-cursor";
import type { Actor } from "../keys/actor";
import { ownConditions } from "./own-conditions";
import type { OwnFilter } from "./own-conditions";
import { selectOwn } from "./select-own";
import { toSummary } from "./to-summary";
import type { MailSummary } from "./to-summary";

/** A page of the agent's own mail, newest first. */
export async function listOwn(
  actor: Actor,
  filter: OwnFilter,
): Promise<{ messages: MailSummary[]; next: string | null }> {
  const { limit } = filter;
  const rows = await selectOwn(actor, {
    where: ownConditions(filter),
    order: [desc(messages.receivedAt), desc(messages.id)],
    limit: limit + 1,
  });
  const page = rows.slice(0, limit);
  const last = rows.length > limit ? page.at(-1) : undefined;
  return {
    messages: page.map((row) => toSummary(row)),
    next: last ? messageCursor.write({ at: last.receivedAt.getTime(), id: last.id }) : null,
  };
}
