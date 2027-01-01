import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { drawList } from "../../../output/draw-list";
import { showAnswer } from "../../../output/show-answer";
import { REPO_ARGUMENT } from "../../../repos/repository-arguments";
import type { Command } from "../../../types";

const SHORT_ID = 7;

/** `agenticid repos branches list`. */
export const reposBranchesList: Command = {
  path: ["repos", "branches", "list"],
  summary: "List a repository's branches (Read)",
  example: "agenticid repos branches list rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/repos/{id}/branches", { path });
    showAnswer(context, answer, () =>
      drawList({
        rows: answer.branches.map((branch) => [
          branch.name,
          branch.sha.slice(0, SHORT_ID),
          branch.default ? "default" : "",
        ]),
        header: ["BRANCH", "COMMIT", ""],
        empty: "No branches yet",
      }),
    );
  },
};
