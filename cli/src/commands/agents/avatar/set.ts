import { AVATAR_FLAGS } from "../../../agents/avatar-flags";
import { readAvatar } from "../../../agents/read-avatar";
import { writeAvatar } from "../../../agents/write-avatar";
import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { usageError } from "../../../flags/usage-error";
import { showAnswer } from "../../../output/show-answer";
import { AGENT_ARGUMENT } from "../../../teams/team-arguments";
import type { Command } from "../../../types";

/** `agenticid agents avatar set`. */
export const agentsAvatarSet: Command = {
  path: ["agents", "avatar", "set"],
  summary:
    "Save an agent's avatar (the agent itself or a manager key); what you leave out keeps its value",
  example:
    "agenticid agents avatar set ada --avatar-shape clover --avatar-eyes round --avatar-color rose",
  positionals: [AGENT_ARGUMENT],
  flags: AVATAR_FLAGS,
  auth: true,
  run: async (context) => {
    const body = readAvatar(context);
    if (!body) {
      throw usageError("Give at least one of --avatar-shape, --avatar-eyes, --avatar-color");
    }
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "PUT /v1/agents/{id}/avatar", { path, body });
    showAnswer(context, answer, () => `Avatar saved: ${writeAvatar(answer.avatar)}\n`);
  },
};
