import { getAgentByRef } from "../../agents/get-agent-by-ref";
import { AREA_CRUMBS } from "../area-crumbs";
import type { ItemContext } from "../context";
import type { KindItem } from "../item";

/** An agent, by its id or its slug. */
export async function agentItem(ctx: ItemContext, ref: string): Promise<KindItem> {
  const agent = await getAgentByRef(ctx, ref);
  return {
    title: agent.displayName,
    subtitle: [agent.title, agent.team].filter(Boolean).join(" · ") || "AI agent",
    area: "agents",
    nativePath: `/agents/${agent.slug}`,
    parent: AREA_CRUMBS.agents,
    breadcrumbs: [AREA_CRUMBS.agents],
    details: [
      { label: "Address", value: agent.address ?? "No mailbox" },
      ...(agent.title ? [{ label: "Title", value: agent.title }] : []),
      ...(agent.team ? [{ label: "Team", value: agent.team }] : []),
      { label: "Status", value: agent.status },
    ],
    chips: [{ label: "agent", value: agent.slug }],
    comment: true,
  };
}
