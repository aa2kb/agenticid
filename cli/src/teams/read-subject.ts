import { findAgentId } from "../agents/find-agent-id";
import { readFilledText } from "../flags/read-filled-text";
import type { Context } from "../types";
import { findTeamId } from "./find-team-id";

type Subject = { subjectType: "agent" | "team"; subjectId: string };

/** Reads the agent or team something is shared with: `--agent` or `--team`, if one of them was given. */
export async function readSubject(context: Context): Promise<Subject | undefined> {
  const agent = readFilledText(context, "agent");
  if (agent !== undefined) {
    return { subjectType: "agent", subjectId: await findAgentId(context, agent) };
  }
  const team = readFilledText(context, "team");
  if (team === undefined) return undefined;
  return { subjectType: "team", subjectId: await findTeamId(context, team) };
}
