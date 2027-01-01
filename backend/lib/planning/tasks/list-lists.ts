import type { Caller } from "../../teams/caller";
import { resolveSubject } from "../access";
import type { AgentRef } from "../agent-ref";
import { subjectRef } from "../subject-ref";
import { describeLists } from "./describe-lists";
import type { TaskList } from "./describe-lists";
import { listsOf } from "./lists-of";

/** The lists an agent may open, by name. */
export async function listLists(
  caller: Caller,
  query: { agent?: string | undefined },
): Promise<{ agent: AgentRef; lists: TaskList[] }> {
  const subject = await resolveSubject(caller, query.agent, "read");
  const { lists, teams } = await listsOf(caller.workspaceId, subject.id);
  return {
    agent: subjectRef(subject),
    lists: await describeLists(caller.workspaceId, lists, { subject, teams }),
  };
}
