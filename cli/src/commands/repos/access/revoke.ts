import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { showAnswer } from "../../../output/show-answer";
import { REPO_ARGUMENT } from "../../../repos/repository-arguments";
import type { Command } from "../../../types";

/** `agenticid repos access revoke`. */
export const reposAccessRevoke: Command = {
  path: ["repos", "access", "revoke"],
  summary: "Remove a grant (owner)",
  example: "agenticid repos access revoke rp_abc123 rg_abc123",
  positionals: [REPO_ARGUMENT, { name: "grant", description: "Grant id (rg_…)", required: true }],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0), grantId: readArgument(context, 1) };
    const answer = await request(context, "DELETE /v1/repos/{id}/access/{grantId}", { path });
    showAnswer(context, answer, () => `Removed ${answer.id}\n`);
  },
};
