import { messages } from "@schema";
import { and, asc, eq, or } from "void/db";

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

const MESSAGE_LIMIT = 200;

/** An email thread in the mail the asker may read. */
export async function threadItem(ctx: ItemContext, id: string): Promise<KindItem> {
  const inThread = await db
    .select()
    .from(messages)
    .where(and(mailScope(ctx), or(eq(messages.threadId, id), eq(messages.id, id))))
    .orderBy(asc(messages.receivedAt), asc(messages.id))
    .limit(MESSAGE_LIMIT);
  const [first] = inThread;
  if (!first) throw notFound();
  const latest = inThread.at(-1) ?? first;
  const owner = await agentRowFor(ctx, first.agentId);
  const inbox = itemCrumb(`${owner.name}'s inbox`, itemRef("inbox", owner.id));
  return {
    title: first.subject || "(no subject)",
    subtitle: `Email thread in ${owner.name}'s inbox`,
    area: "inbox",
    nativePath: `/inbox${queryText({ agent: owner.slug, message: first.id })}`,
    parent: inbox,
    breadcrumbs: [AREA_CRUMBS.inbox, inbox],
    details: [
      { label: "Messages", value: String(inThread.length) },
      { label: "Started by", value: senderLine(first) },
      { label: "Latest", value: utcMinute(latest.receivedAt) },
    ],
    chips: [{ label: "inbox", value: owner.name }],
    comment: true,
  };
}
