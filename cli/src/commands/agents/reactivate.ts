import { request } from "../../api/request";
import { readArgument } from "../../flags/read-argument";
import { showAnswer } from "../../output/show-answer";
import { AGENT_ARGUMENT } from "../../teams/team-arguments";
import type { Command } from "../../types";

/** `agenticid agents reactivate`. */
export const agentsReactivate: Command = {
  path: ["agents", "reactivate"],
  summary:
    "Reactivate a deactivated agent (needs a manager key); it rejoins All Agents, and needs new keys",
  example: "agenticid agents reactivate billing-bot",
  positionals: [AGENT_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "POST /v1/agents/{id}/reactivate", { path });
    showAnswer(context, answer, () => `Reactivated ${answer.agent.displayName}\n`);
  },
};
