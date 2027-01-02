import { messages } from "@schema";
import { eq } from "void/db";

import { notFound } from "../api/not-found";
import type { Actor } from "../keys/actor";
import { selectOwn } from "./select-own";
import type { MailRow } from "./select-own";

/** One message of the agent's own mail. An id of another agent or another workspace answers "not found". */
export async function findOwn(actor: Actor, id: string): Promise<MailRow> {
  const [row] = await selectOwn(actor, { where: [eq(messages.id, id)], limit: 1 });
  if (!row) throw notFound();
  return row;
}
