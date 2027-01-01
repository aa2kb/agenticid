import { request } from "../../../api/request";
import { DATABASE_ARGUMENT, TABLE_ARGUMENT } from "../../../databases/database-arguments";
import { readTablePath } from "../../../databases/read-table-path";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases tables archive`. */
export const databasesTablesArchive: Command = {
  path: ["databases", "tables", "archive"],
  summary: "Archive a table (Owner); its rows are kept",
  example: "agenticid databases tables archive dbs_abc123 orders",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = readTablePath(context);
    const answer = await request(context, "POST /v1/databases/{id}/tables/{table}/archive", {
      path,
    });
    showAnswer(context, answer, () => `Archived table ${answer.table.key}\n`);
  },
};
