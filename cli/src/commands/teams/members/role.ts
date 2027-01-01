import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { requireText } from "../../../flags/require-text";
import { showAnswer } from "../../../output/show-answer";
import { readTeamId } from "../../../teams/read-team-id";
import { AGENT_ARGUMENT, TEAM_ARGUMENT } from "../../../teams/team-arguments";
import type { Command } from "../../../types";

/** `agenticid teams members role`. */
export const teamsMembersRole: Command = {
  path: ["teams", "members", "role"],
  summary: "Make a member a manager or a plain member (owner or admin)",
  example: "agenticid teams members role Research ada --role manager",
  positionals: [TEAM_ARGUMENT, AGENT_ARGUMENT],
  flags: [{ name: "role", type: "string", description: "manager or member" }],
  auth: true,
  run: async (context) => {
    const role = requireText(context, "role");
    const answer = await request(context, "PATCH /v1/teams/{id}/members/{agentId}", {
      path: { id: await readTeamId(context), agentId: readArgument(context, 1) },
      body: { role },
    });
    showAnswer(context, answer, () => `Role is now ${role} for ${answer.member.name}\n`);
  },
};
