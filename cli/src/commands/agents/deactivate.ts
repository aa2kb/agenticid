import { readAgentId } from "../../agents/read-agent-id";
import { request } from "../../api/request";
import { YES_FLAG, confirmAction } from "../../flags/confirm-action";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid agents deactivate`. */
export const agentsDeactivate: Command = {
  path: ["agents", "deactivate"],
  summary: "Deactivate an agent for good and revoke its keys (needs a manager key)",
  example: "agenticid agents deactivate billing-bot --yes",
  positionals: [{ name: "agent", description: "Agent id, slug or address", required: true }],
  flags: [YES_FLAG],
  auth: true,
  run: async (context) => {
    confirmAction(context, "Deactivating an agent");
    const path = { id: await readAgentId(context) };
    const answer = await request(context, "DELETE /v1/agents/{id}", { path });
    showAnswer(context, answer, () => `Deactivated ${answer.agent.displayName}\n`);
  },
};
