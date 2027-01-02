import { notFound } from "../../api/not-found";
import type { Caller } from "../../teams/caller";
import { resolveSubject } from "../access";
import type { Target } from "../target";
import { describeLists } from "./describe-lists";
import type { TaskList } from "./describe-lists";
import { openList } from "./open-list";

/** One list the agent may open. */
export async function getList(caller: Caller, { id, agent }: Target): Promise<TaskList> {
  const subject = await resolveSubject(caller, agent, "read");
  const { workspaceId } = caller;
  const { list, teams } = await openList(workspaceId, { agentId: subject.id, listId: id });
  const [described] = await describeLists(workspaceId, [list], { subject, teams });
  if (!described) throw notFound();
  return described;
}
