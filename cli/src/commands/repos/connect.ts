import type { RepositoryConnection } from "@/lib/api/operations";

import { request } from "../../api/request";
import { readArgument } from "../../flags/read-argument";
import { drawFields } from "../../output/draw-fields";
import { showAnswer } from "../../output/show-answer";
import { REPO_ARGUMENT } from "../../repos/repository-arguments";
import type { Command } from "../../types";

const WIDTH = 10;

function describeConnection(connection: RepositoryConnection): string {
  const { cloneUrl, username, password, tokenScopes, commands } = connection;
  const fields = drawFields(
    [
      ["Remote", cloneUrl],
      ["Username", username],
      ["Password", password],
      ["Scopes", tokenScopes.join(", ")],
    ],
    WIDTH,
  );
  return `${fields}\n${commands.clone}\n# or, with the token in AGENTICID_GIT_TOKEN:\n${commands.cloneWithToken}\n`;
}

/** `agenticid repos connect`. */
export const reposConnect: Command = {
  path: ["repos", "connect"],
  summary: "How to connect to a repository with Git (Read)",
  example: "agenticid repos connect rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/repos/{id}/connection", { path });
    showAnswer(context, answer, () => describeConnection(answer.connection));
  },
};
