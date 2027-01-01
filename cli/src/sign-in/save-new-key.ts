import type { Workspace } from "../config/config";
import { readConfig } from "../config/read-config";
import { writeConfig } from "../config/write-config";
import type { Context } from "../types";

type NewKey = { agent: string; key: string; isOwn: boolean };

/** Puts the new key where the calling key was, which it replaces. */
function replaceKey(workspace: Workspace, { keySource, agent }: Context, key: string): void {
  const entry = keySource === "agent" && agent !== null ? workspace.agents?.[agent] : undefined;
  if (entry) entry.api_key = key;
  else workspace.main_key = key;
}

/** Saves a key made with a saved key, and says whether it did. An agent that is saved already keeps its key. */
export async function saveNewKey(
  context: Context,
  { agent, key, isOwn }: NewKey,
): Promise<boolean> {
  if (context.keySource !== "agent" && context.keySource !== "main") return false;
  const config = await readConfig(context.io);
  const workspace = config.workspaces[context.workspace];
  if (!workspace || (!isOwn && workspace.agents?.[agent] !== undefined)) return false;
  if (isOwn) replaceKey(workspace, context, key);
  else workspace.agents = { ...workspace.agents, [agent]: { api_key: key } };
  await writeConfig(context.io, config);
  return true;
}
