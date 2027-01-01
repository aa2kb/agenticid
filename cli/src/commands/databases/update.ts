import { request } from "../../api/request";
import { DATABASE_ARGUMENT } from "../../databases/database-arguments";
import { describeDatabase } from "../../databases/describe-database";
import { readArgument } from "../../flags/read-argument";
import { readText } from "../../flags/read-text";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid databases update`. */
export const databasesUpdate: Command = {
  path: ["databases", "update"],
  summary: "Rename a database or change its description (Owner)",
  example: 'agenticid databases update dbs_abc123 --name "Customer orders"',
  positionals: [DATABASE_ARGUMENT],
  flags: [
    { name: "name", type: "string", description: "The new name" },
    { name: "description", type: "string", description: "The new description" },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/databases/{id}", {
      path: { id: readArgument(context, 0) },
      body: {
        name: readText(context, "name"),
        description: readText(context, "description"),
      },
    });
    showAnswer(context, answer, () => describeDatabase(answer.database));
  },
};
