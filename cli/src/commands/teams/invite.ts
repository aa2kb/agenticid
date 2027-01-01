import { request } from "../../api/request";
import { readArgument } from "../../flags/read-argument";
import { readText } from "../../flags/read-text";
import { showAnswer } from "../../output/show-answer";
import { readTeamId } from "../../teams/read-team-id";
import { AGENT_ARGUMENT, TEAM_ARGUMENT } from "../../teams/team-arguments";
import type { Command } from "../../types";

/** `agenticid teams invite`. */
export const teamsInvite: Command = {
  path: ["teams", "invite"],
  summary: "Invite an agent to a team (owner, manager or admin); it stays pending until accepted",
  example: 'agenticid teams invite Research ada --message "Join us"',
  positionals: [TEAM_ARGUMENT, AGENT_ARGUMENT],
  flags: [{ name: "message", type: "string", description: "A short note for the invitee" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/teams/{id}/invitations", {
      path: { id: await readTeamId(context) },
      body: { agentId: readArgument(context, 1), message: readText(context, "message") },
    });
    const { id, invitee, status } = answer.invitation;
    showAnswer(context, answer, () => `Invitation ${id} to ${invitee.name} is ${status}\n`);
  },
};
