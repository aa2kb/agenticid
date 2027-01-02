import type { Caller } from "../../teams/caller";
import { pageOf } from "../../teams/page-of";
import type { PageQuery } from "../../teams/page-of";
import { getAgentByRef } from "../get-agent-by-ref";
import { ACTIVITY_TYPES } from "./activity-event";
import type { ActivityEvent, ActivityType } from "./activity-event";
import { collectActivity } from "./collect-activity";

const PAGE = 25;

/** A page of an agent's activity, of one type or of all, as far as the caller may see it. */
export async function listActivity(
  caller: Caller,
  ref: string,
  query: PageQuery & { type?: ActivityType | undefined },
): Promise<{ items: ActivityEvent[]; next: string | null }> {
  const agent = await getAgentByRef(caller, ref);
  const types = query.type ? [query.type] : ACTIVITY_TYPES;
  return pageOf(await collectActivity(caller, agent, types), query, PAGE);
}
