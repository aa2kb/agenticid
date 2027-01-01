import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { showAnswer } from "../../../output/show-answer";
import { REPO_ARGUMENT } from "../../../repos/repository-arguments";
import type { Command } from "../../../types";

/** `agenticid repos tokens revoke`. */
export const reposTokensRevoke: Command = {
  path: ["repos", "tokens", "revoke"],
  summary: "Revoke one of your Git tokens",
  example: "agenticid repos tokens revoke rp_abc123 rt_abc123",
  positionals: [
    REPO_ARGUMENT,
    { name: "token", description: "Token id (rt_…, see `repos tokens list`)", required: true },
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0), tokenId: readArgument(context, 1) };
    const answer = await request(context, "DELETE /v1/repos/{id}/tokens/{tokenId}", { path });
    showAnswer(context, answer, () => `Revoked ${answer.id}\n`);
  },
};
