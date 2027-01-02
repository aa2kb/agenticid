import { messages } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Actor } from "../keys/actor";
import { findOwn } from "./find-own";
import { messageDetail } from "./message-detail";
import type { MailDetail } from "./message-detail";
import { mine } from "./mine";

/** Marks received mail read or unread; sent mail is always read. */
export async function markOwn(
  actor: Actor,
  id: string,
  { read }: { read: boolean },
): Promise<MailDetail> {
  const row = await findOwn(actor, id);
  if (row.direction === "out") return messageDetail(actor, row);
  const readAt = read ? (row.readAt ?? new Date()) : null;
  await db
    .update(messages)
    .set({ readAt })
    .where(and(mine(actor), eq(messages.id, id)));
  return messageDetail(actor, { ...row, readAt });
}
