import { messages } from "@schema";
import type { SQL } from "void/db";
import { and } from "void/db";

import { db } from "@/server/database";

import type { Actor } from "../keys/actor";
import { mine } from "./mine";

export type MailRow = typeof messages.$inferSelect;
type Selection = {
  /** Conditions beside the owner; an undefined one is left out. */
  where: readonly (SQL | undefined)[];
  order?: SQL[];
  limit: number;
};

/** Reads messages of the agent's own mail. */
export async function selectOwn(
  actor: Actor,
  { where, order = [], limit }: Selection,
): Promise<MailRow[]> {
  return db
    .select()
    .from(messages)
    .where(and(mine(actor), ...where))
    .orderBy(...order)
    .limit(limit);
}
