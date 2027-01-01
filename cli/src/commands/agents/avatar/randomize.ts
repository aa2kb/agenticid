import { writeAvatar } from "../../../agents/write-avatar";
import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { showAnswer } from "../../../output/show-answer";
import { AGENT_ARGUMENT } from "../../../teams/team-arguments";
import type { Command } from "../../../types";

/** `agenticid agents avatar randomize`. */
export const agentsAvatarRandomize: Command = {
  path: ["agents", "avatar", "randomize"],
  summary: "Pick and save a random avatar",
  example: "agenticid agents avatar randomize ada",
  positionals: [AGENT_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "POST /v1/agents/{id}/avatar/randomize", { path });
    showAnswer(context, answer, () => `Avatar saved: ${writeAvatar(answer.avatar)}\n`);
  },
};
