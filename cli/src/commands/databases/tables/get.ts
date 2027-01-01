import { request } from "../../../api/request";
import { DATABASE_ARGUMENT, TABLE_ARGUMENT } from "../../../databases/database-arguments";
import { describeTable } from "../../../databases/describe-table";
import { readTablePath } from "../../../databases/read-table-path";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases tables get`. */
export const databasesTablesGet: Command = {
  path: ["databases", "tables", "get"],
  summary: "Show one table with its fields",
  example: "agenticid databases tables get dbs_abc123 orders",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = readTablePath(context);
    const answer = await request(context, "GET /v1/databases/{id}/tables/{table}", { path });
    showAnswer(context, answer, () => describeTable(answer.table));
  },
};
