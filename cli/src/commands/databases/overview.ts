import { request } from "../../api/request";
import { DATABASE_ARGUMENT } from "../../databases/database-arguments";
import { readArgument } from "../../flags/read-argument";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid databases overview`. */
export const databasesOverview: Command = {
  path: ["databases", "overview"],
  summary: "Show every table with its number of fields and rows",
  example: "agenticid databases overview dbs_abc123",
  positionals: [DATABASE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/databases/{id}/overview", { path });
    showAnswer(context, answer, () => {
      const list = drawList({
        rows: answer.tables.map(({ key, label, fields, rows }) => [
          key,
          label,
          String(fields),
          String(rows),
        ]),
        header: ["KEY", "LABEL", "FIELDS", "ROWS"],
        empty: "No tables",
      });
      return `${list}Total ${answer.totals.tables} tables, ${answer.totals.rows} rows\n`;
    });
  },
};
