import type { Agent } from "@/lib/api/operations";

import type { OperationAnswer } from "../api/operation-input";
import { request } from "../api/request";
import { agentEntry } from "../config/agent-entry";
import { DEFAULT_API_URL } from "../config/config";
import type { Workspace } from "../config/config";
import { MAIN_FLAG } from "../config/main-flag";
import { openWorkspace } from "../config/open-workspace";
import { readConfig } from "../config/read-config";
import { writeConfig } from "../config/write-config";
import { isOn } from "../flags/is-on";
import { readText } from "../flags/read-text";
import { usageError } from "../flags/usage-error";
import { showAnswer } from "../output/show-answer";
import { CliError, EXIT } from "../types";
import type { Command, Context } from "../types";

type Me = OperationAnswer<"GET /v1/me">;

const NOTE = "Note: this key's agent is not an Admin, so admin commands will be refused\n";

/** Reads the key to save: the flag, the environment or a hidden prompt. */
async function readKey(context: Context): Promise<string> {
  const { env, secret, stdin } = context.io;
  const given = readText(context, "key") ?? env.AGENTICID_API_KEY ?? "";
  const typed = given === "" ? ((await secret("AgenticID key: ")) ?? (await stdin())) : given;
  const key = typed.trim();
  if (key === "") throw usageError("No key given. Create one on the agent's page in the console");
  return key;
}

function checkFlags(context: Context): void {
  if (!isOn(context, "main") || context.chosenAgent === null) return;
  throw usageError("Use --main or --agent, not both");
}

/** A key that is saved for an agent must be that agent's own. */
function checkOwner({ chosenAgent }: Context, id: string): void {
  if (chosenAgent === null || chosenAgent === id) return;
  const message = `This key belongs to agent ${id}, not ${chosenAgent}`;
  throw new CliError("wrong_agent", message, { exit: EXIT.usage });
}

function saveAgentKey(workspace: Workspace, key: string, { id, displayName }: Agent): void {
  workspace.agents = { ...workspace.agents, [id]: agentEntry(key, displayName) };
  const hasChoice = workspace.default_agent !== undefined || workspace.main_key !== undefined;
  if (!hasChoice) workspace.default_agent = id;
}

async function saveKey(context: Context, key: string, agent: Agent): Promise<void> {
  const config = await readConfig(context.io);
  const workspace = openWorkspace(config, context.workspace);
  delete workspace.api_url;
  if (context.apiUrl !== DEFAULT_API_URL) workspace.api_url = context.apiUrl;
  if (isOn(context, "main")) workspace.main_key = key;
  else saveAgentKey(workspace, key, agent);
  config.default_workspace ??= context.workspace;
  await writeConfig(context.io, config);
}

function showSignIn(context: Context, { agent, scopes }: Me): void {
  const { workspace } = context;
  const isMain = isOn(context, "main");
  const isLimited = isMain && agent.role !== "admin";
  const warning = isLimited ? "This key's agent is not an Admin" : undefined;
  const answer = { workspace, saved: isMain ? "main" : "agent", agent, scopes, warning };
  showAnswer(context, answer, () => {
    const kind = isMain ? "main key" : `agent ${agent.id}`;
    const who = `${agent.displayName} <${agent.address ?? ""}>`;
    return `Signed in as ${who} (workspace ${workspace}, ${kind})\n${isLimited ? NOTE : ""}`;
  });
}

/** `agenticid login`. */
export const loginCommand: Command = {
  path: ["login"],
  summary: "Save an agent's key, or the workspace's main key, in ~/.agenticid/config.yaml",
  example:
    "agenticid login --workspace acme --agent ag_0123456789abcdef   (or: agenticid login --workspace acme --main)",
  positionals: [],
  flags: [
    {
      name: "key",
      type: "string",
      description: "The key (otherwise AGENTICID_API_KEY or a hidden prompt)",
    },
    MAIN_FLAG,
  ],
  run: async (context) => {
    const key = await readKey(context);
    checkFlags(context);
    const me = await request(context, "GET /v1/me", { key });
    if (!isOn(context, "main")) checkOwner(context, me.agent.id);
    await saveKey(context, key, me.agent);
    showSignIn(context, me);
  },
};
