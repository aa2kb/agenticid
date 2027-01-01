import type { CreatedRepositoryToken } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { readNumber } from "../../../flags/read-number";
import { requireText } from "../../../flags/require-text";
import { usageError } from "../../../flags/usage-error";
import { showAnswer } from "../../../output/show-answer";
import { writeDate } from "../../../output/write-date";
import { REPO_ARGUMENT } from "../../../repos/repository-arguments";
import type { Command } from "../../../types";

function describeToken({ secret, token }: CreatedRepositoryToken): string {
  return `${secret}\n\nShown once. Use it as the Git password (any username). It expires ${writeDate(token.expiresAt)}.\n`;
}

/** `agenticid repos tokens create`. */
export const reposTokensCreate: Command = {
  path: ["repos", "tokens", "create"],
  summary: "Create a Git token for yourself; its secret is printed once",
  example: "agenticid repos tokens create rp_abc123 --scope write --expires-in 3600",
  positionals: [REPO_ARGUMENT],
  flags: [
    {
      name: "scope",
      type: "string",
      description: "read (clone, fetch, pull) or write (also push)",
    },
    { name: "expires-in", type: "number", description: "Seconds, 60 to 7776000 (default 86400)" },
  ],
  auth: true,
  run: async (context) => {
    const scope = requireText(context, "scope");
    if (scope !== "read" && scope !== "write") throw usageError("--scope must be read or write");
    const answer = await request(context, "POST /v1/repos/{id}/tokens", {
      path: { id: readArgument(context, 0) },
      body: { scope, expiresIn: readNumber(context, "expires-in") },
    });
    showAnswer(context, answer, () => describeToken(answer));
  },
};
