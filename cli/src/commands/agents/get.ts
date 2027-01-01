import type { AgentEntry } from "@/lib/api/operations";

import { readAgentId } from "../../agents/read-agent-id";
import { request } from "../../api/request";
import { drawCard } from "../../output/draw-card";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

function describeAgent(agent: AgentEntry): string {
  return drawCard({
    heading: `${agent.displayName} <${agent.address ?? ""}>`,
    fields: [
      ["Id", agent.id],
      ["Role", agent.role],
      ["Status", agent.status],
      ["Title", agent.title],
      ["Team", agent.team],
      ["Manager", agent.managerId ?? "none"],
    ],
  });
}

/** `agenticid agents get`. */
export const agentsGet: Command = {
  path: ["agents", "get"],
  summary: "Show one agent",
  example: "agenticid agents get billing-bot",
  positionals: [{ name: "agent", description: "Agent id, slug or address", required: true }],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readAgentId(context) };
    const answer = await request(context, "GET /v1/agents/{id}", { path });
    showAnswer(context, answer, () => describeAgent(answer.agent));
  },
};
