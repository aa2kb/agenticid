import { ROLE_FLAG } from "../../agents/agent-flags";
import { findAgentId } from "../../agents/find-agent-id";
import { request } from "../../api/request";
import type { AgentEntry } from "../../config/config";
import { openWorkspace } from "../../config/open-workspace";
import { readConfig } from "../../config/read-config";
import { writeConfig } from "../../config/write-config";
import { isOn } from "../../flags/is-on";
import { readText } from "../../flags/read-text";
import { requireText } from "../../flags/require-text";
import { showAnswer } from "../../output/show-answer";
import type { Command, Context } from "../../types";

/** Saves the new key under the agent, in the current workspace. */
async function saveKey(context: Context, agent: string, entry: AgentEntry): Promise<void> {
  const config = await readConfig(context.io);
  const workspace = openWorkspace(config, context.workspace);
  workspace.agents = { ...workspace.agents, [agent]: entry };
  config.default_workspace ??= context.workspace;
  await writeConfig(context.io, config);
}

/** `agenticid keys create`. */
export const keysCreate: Command = {
  path: ["keys", "create"],
  summary: "Admin: add one named key without replacing existing keys",
  example: "agenticid keys create --agent billing --name Invoices",
  positionals: [],
  flags: [
    { name: "agent", type: "string", description: "Required agent id, slug or address" },
    { name: "name", type: "string", description: "Required label for the new key" },
    ROLE_FLAG,
    {
      name: "save",
      type: "boolean",
      description:
        "Save the new key in ~/.agenticid/config.yaml under the agent ID (in the current team) instead of printing it",
    },
  ],
  auth: true,
  run: async (context) => {
    const name = requireText(context, "name");
    const agent = await findAgentId(context, requireText(context, "agent"));
    const answer = await request(context, "POST /v1/agents/{id}/keys", {
      path: { id: agent },
      body: { name, role: readText(context, "role") },
    });
    const { key, apiKey } = answer;
    if (!isOn(context, "save")) {
      showAnswer(context, answer, () => `New key (shown once): ${key}\n`);
      return;
    }
    await saveKey(context, agent, { api_key: key, name });
    const { workspace } = context;
    showAnswer(
      context,
      { apiKey, saved: true, workspace, agent },
      () => `New key ${apiKey.prefix}… saved to workspace ${workspace}, agent ${agent}\n`,
    );
  },
};
