import { writeAvatar } from "../../../agents/write-avatar";
import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { showAnswer } from "../../../output/show-answer";
import { AGENT_ARGUMENT } from "../../../teams/team-arguments";
import type { Command } from "../../../types";

/** `agenticid agents avatar get`. */
export const agentsAvatarGet: Command = {
  path: ["agents", "avatar", "get"],
  summary: "Show an agent's avatar",
  example: "agenticid agents avatar get ada",
  positionals: [AGENT_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const { agent } = await request(context, "GET /v1/agents/{id}/profile", { path });
    const { avatar } = agent;
    showAnswer(context, { avatar }, () => `${writeAvatar(avatar)}\n`);
  },
};
