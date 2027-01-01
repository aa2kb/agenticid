import type { RepositoryToken } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { drawList } from "../../../output/draw-list";
import { showAnswer } from "../../../output/show-answer";
import { writeDate } from "../../../output/write-date";
import { REPO_ARGUMENT } from "../../../repos/repository-arguments";
import type { Command } from "../../../types";

function drawToken({ id, prefix, scope, status, expiresAt }: RepositoryToken): string[] {
  return [id, prefix, scope, status, writeDate(expiresAt)];
}

/** `agenticid repos tokens list`. */
export const reposTokensList: Command = {
  path: ["repos", "tokens", "list"],
  summary: "Your Git tokens for a repository (never anyone else's)",
  example: "agenticid repos tokens list rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/repos/{id}/tokens", { path });
    showAnswer(context, answer, () => {
      const rows = answer.tokens.map((token) => drawToken(token));
      const header = ["ID", "TOKEN", "SCOPE", "STATUS", "EXPIRES"];
      return drawList({ rows, header, empty: "No tokens yet" });
    });
  },
};
