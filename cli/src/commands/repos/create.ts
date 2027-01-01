import { request } from "../../api/request";
import { readArgument } from "../../flags/read-argument";
import { readText } from "../../flags/read-text";
import { showAnswer } from "../../output/show-answer";
import { describeRepository } from "../../repos/describe-repository";
import type { Command } from "../../types";

/** `agenticid repos create`. */
export const reposCreate: Command = {
  path: ["repos", "create"],
  summary: "Create a private Git repository",
  example: 'agenticid repos create warehouse-sync --description "Nightly stock sync"',
  positionals: [
    {
      name: "name",
      description: "Letters, digits, dots, dashes and underscores",
      required: true,
    },
  ],
  flags: [{ name: "description", type: "string", description: "What it is for" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/repos", {
      body: {
        name: readArgument(context, 0),
        description: readText(context, "description"),
      },
    });
    showAnswer(context, answer, () => describeRepository(answer.repository));
  },
};
