import { AGENT_FLAGS, ROLE_FLAG } from "../../agents/agent-flags";
import { readAgentId } from "../../agents/read-agent-id";
import { readProfile } from "../../agents/read-profile";
import { request } from "../../api/request";
import { hasValues } from "../../flags/has-values";
import { readText } from "../../flags/read-text";
import { usageError } from "../../flags/usage-error";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid agents update`. */
export const agentsUpdate: Command = {
  path: ["agents", "update"],
  summary: "Change role (Admin) or profile fields (manager)",
  example: 'agenticid agents update billing-bot --title "Accountant"',
  positionals: [{ name: "agent", description: "Agent id, slug or address", required: true }],
  flags: [...AGENT_FLAGS, ROLE_FLAG],
  auth: true,
  run: async (context) => {
    const body = { ...(await readProfile(context)), role: readText(context, "role") };
    if (!hasValues(body)) {
      throw usageError("Give at least one of --name, --title, --team, --manager, --role");
    }
    const path = { id: await readAgentId(context) };
    const answer = await request(context, "PATCH /v1/agents/{id}", { path, body });
    showAnswer(context, answer, () => `Updated ${answer.agent.displayName}\n`);
  },
};
