import { mailboxes } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../../api/not-found";
import { agentRowFor } from "../agent-row";
import { AREA_CRUMBS } from "../area-crumbs";
import type { ItemContext } from "../context";
import type { KindItem } from "../item";
import { queryText } from "../query-text";

/** An agent's inbox, by the agent's id or slug. An agent opens only its own. */
export async function inboxItem(ctx: ItemContext, ref: string): Promise<KindItem> {
  const agent = await agentRowFor(ctx, ref);
  if (!ctx.console && agent.id !== (ctx.agentId ?? ctx.me.id)) throw notFound();
  const [mailbox] = await db
    .select({ address: mailboxes.address })
    .from(mailboxes)
    .where(and(eq(mailboxes.workspaceId, ctx.workspaceId), eq(mailboxes.agentId, agent.id)))
    .limit(1);
  return {
    title: `${agent.name}'s inbox`,
    subtitle: mailbox?.address ?? "Inbox",
    area: "inbox",
    nativePath: `/inbox${queryText({ agent: agent.slug })}`,
    parent: AREA_CRUMBS.inbox,
    breadcrumbs: [AREA_CRUMBS.inbox],
    details: [
      { label: "Address", value: mailbox?.address ?? "No mailbox" },
      { label: "Agent", value: agent.name },
    ],
    chips: [{ label: "agent", value: agent.slug }],
    comment: true,
  };
}
