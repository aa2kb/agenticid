import { request } from "../../api/request";
import { DATABASE_ARGUMENT } from "../../databases/database-arguments";
import { describeUsage } from "../../databases/describe-usage";
import { isOn } from "../../flags/is-on";
import { readArgument } from "../../flags/read-argument";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid databases usage`. */
export const databasesUsage: Command = {
  path: ["databases", "usage"],
  summary: "Show how much of the database's 10 GiB it uses",
  example: "agenticid databases usage dbs_abc123 --refresh",
  positionals: [DATABASE_ARGUMENT],
  flags: [
    {
      name: "refresh",
      type: "boolean",
      description: "Measure again now instead of using a measurement less than a minute old",
    },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/databases/{id}/usage", {
      path: { id: readArgument(context, 0) },
      query: { refresh: isOn(context, "refresh") ? "true" : undefined },
    });
    showAnswer(context, answer, () => `${describeUsage(answer.usage)}\n`);
  },
};
