import { readOnly } from "@/server/cutover";

import { allAgentsInsert } from "./all-agents-insert";

/** Makes sure the workspace has its All Agents team (older and new workspaces alike). Safe to repeat and to run at once. */
export async function ensureAllAgents(workspaceId: string): Promise<void> {
  if (!readOnly()) await allAgentsInsert(workspaceId);
}
