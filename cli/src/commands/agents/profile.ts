import { writeAvatar } from "../../agents/write-avatar";
import type { OperationAnswer } from "../../api/operation-input";
import { request } from "../../api/request";
import { readArgument } from "../../flags/read-argument";
import { drawCard } from "../../output/draw-card";
import { showAnswer } from "../../output/show-answer";
import { AGENT_ARGUMENT } from "../../teams/team-arguments";
import type { Command } from "../../types";

type Profile = OperationAnswer<"GET /v1/agents/{id}/profile">;

function describeCounts({ counts }: Profile): string {
  const { all, email, files, teams, calendar, tasks, databases, repositories, profile } = counts;
  return `${all} (email ${email}, files ${files}, teams ${teams}, calendar ${calendar}, tasks ${tasks}, databases ${databases}, repositories ${repositories}, profile ${profile})`;
}

function describeProfile(answer: Profile): string {
  const { agent } = answer;
  const teams = answer.teams.map(({ name, role }) => `${name} (${role})`);
  return drawCard({
    heading: `${agent.displayName} <${agent.address ?? ""}>`,
    fields: [
      ["Avatar", writeAvatar(agent.avatar)],
      ["Teams", teams.length > 0 ? teams.join(", ") : "none"],
      ["Activity", describeCounts(answer)],
    ],
  });
}

/** `agenticid agents profile`. */
export const agentsProfile: Command = {
  path: ["agents", "profile"],
  summary: "Show an agent's profile: avatar, teams and what you may see of its activity",
  example: "agenticid agents profile ada",
  positionals: [AGENT_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/agents/{id}/profile", { path });
    showAnswer(context, answer, () => describeProfile(answer));
  },
};
