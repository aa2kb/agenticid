import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { showAnswer } from "../../../output/show-answer";
import { describeAccess } from "../../../repos/describe-access";
import { readRole } from "../../../repos/read-role";
import { REPO_ARGUMENT } from "../../../repos/repository-arguments";
import type { Command } from "../../../types";

/** `agenticid repos access update`. */
export const reposAccessUpdate: Command = {
  path: ["repos", "access", "update"],
  summary: "Change a grant between Read and Write (owner)",
  example: "agenticid repos access update rp_abc123 rg_abc123 --role read",
  positionals: [
    REPO_ARGUMENT,
    { name: "grant", description: "Grant id (rg_…, see `repos access list`)", required: true },
  ],
  flags: [{ name: "role", type: "string", description: "read or write" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/repos/{id}/access/{grantId}", {
      path: { id: readArgument(context, 0), grantId: readArgument(context, 1) },
      body: { role: readRole(context) },
    });
    showAnswer(context, answer, () => describeAccess(answer.grant));
  },
};
