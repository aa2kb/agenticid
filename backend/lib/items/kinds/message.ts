import { messages } from "@schema";
import { and, eq } from "void/db";

import { itemRef } from "@/lib/items/item-ref";
import { db } from "@/server/database";

import { notFound } from "../../api/not-found";
import { agentRowFor } from "../agent-row";
import { AREA_CRUMBS } from "../area-crumbs";
import type { ItemContext } from "../context";
import type { KindItem } from "../item";
import { itemCrumb } from "../item-crumb";
import { mailScope } from "../mail-scope";
import { queryText } from "../query-text";
import { senderLine } from "../sender-line";
import { utcMinute } from "../utc-minute";

/** One email in the mail the asker may read; its thread is its parent. */
export async function messageItem(ctx: ItemContext, id: string): Promise<KindItem> {
  const [message] = await db
    .select()
    .from(messages)
    .where(and(mailScope(ctx), eq(messages.id, id)))
    .limit(1);
  if (!message) throw notFound();
  const owner = await agentRowFor(ctx, message.agentId);
  const subject = message.subject || "(no subject)";
  const handled = message.direction === "out" ? "Sent" : "Received";
  const thread = itemCrumb(subject, itemRef("thread", message.threadId || message.id));
  const inbox = itemCrumb(`${owner.name}'s inbox`, itemRef("inbox", owner.id));
  return {
    title: subject,
    subtitle: `${handled} email in ${owner.name}'s inbox`,
    area: "inbox",
    nativePath: `/inbox${queryText({ agent: owner.slug, message: message.id })}`,
    parent: thread,
    breadcrumbs: [AREA_CRUMBS.inbox, inbox, thread],
    details: [
      { label: "From", value: senderLine(message) },
      { label: handled, value: utcMinute(message.receivedAt) },
      { label: "Attachments", value: String(message.attachmentCount) },
    ],
    chips: [{ label: "inbox", value: owner.name }],
    comment: true,
  };
}
