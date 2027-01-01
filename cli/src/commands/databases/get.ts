import { request } from "../../api/request";
import { DATABASE_ARGUMENT } from "../../databases/database-arguments";
import { describeDatabase } from "../../databases/describe-database";
import { readArgument } from "../../flags/read-argument";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid databases get`. */
export const databasesGet: Command = {
  path: ["databases", "get"],
  summary: "Show one database: your role, storage state and usage",
  example: "agenticid databases get dbs_abc123",
  positionals: [DATABASE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/databases/{id}", { path });
    showAnswer(context, answer, () => describeDatabase(answer.database));
  },
};
