import { notFound } from "../../api/not-found";
import { agentRowFor } from "../agent-row";
import { AREA_CRUMBS } from "../area-crumbs";
import type { ItemContext } from "../context";
import { isPlanner } from "../is-planner";
import type { KindItem } from "../item";
import { queryText } from "../query-text";

/** An agent's calendar, by the agent's id or slug. */
export async function calendarItem(ctx: ItemContext, ref: string): Promise<KindItem> {
  const agent = await agentRowFor(ctx, ref);
  const own = ctx.caller.agentId === agent.id;
  if (!isPlanner(ctx) && !own) throw notFound();
  return {
    title: `${agent.name}'s calendar`,
    subtitle: "Calendar",
    area: "calendar",
    nativePath: `/calendar${queryText({ agent: agent.slug })}`,
    parent: AREA_CRUMBS.calendar,
    breadcrumbs: [AREA_CRUMBS.calendar],
    details: [{ label: "Agent", value: agent.name }],
    chips: [{ label: "agent", value: agent.slug }],
    comment: ctx.caller.admin || own,
  };
}
