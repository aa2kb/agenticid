import { request } from "../../api/request";
import { readArgument } from "../../flags/read-argument";
import { showAnswer } from "../../output/show-answer";
import { describeRepository } from "../../repos/describe-repository";
import { REPO_ARGUMENT } from "../../repos/repository-arguments";
import type { Command } from "../../types";

/** `agenticid repos get`. */
export const reposGet: Command = {
  path: ["repos", "get"],
  summary: "One repository, your role and its links (Read)",
  example: "agenticid repos get rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/repos/{id}", { path });
    showAnswer(context, answer, () => describeRepository(answer.repository));
  },
};
