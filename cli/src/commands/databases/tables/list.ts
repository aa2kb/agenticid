import type { DatabaseTable } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { DATABASE_ARGUMENT } from "../../../databases/database-arguments";
import { readArgument } from "../../../flags/read-argument";
import { drawList } from "../../../output/draw-list";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

function drawOne({ key, label, fields, updatedAt, archived }: DatabaseTable): string[] {
  const active = fields.filter((field) => !field.archived).length;
  return [key, label, String(active), String(updatedAt), archived ? "archived" : ""];
}

/** `agenticid databases tables list`. */
export const databasesTablesList: Command = {
  path: ["databases", "tables", "list"],
  summary: "List a database's tables with their fields",
  example: "agenticid databases tables list dbs_abc123",
  positionals: [DATABASE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/databases/{id}/tables", { path });
    showAnswer(context, answer, () => {
      const rows = answer.tables.map((table) => drawOne(table));
      const header = ["KEY", "LABEL", "FIELDS", "UPDATED-AT", ""];
      return drawList({ rows, header, empty: "No tables" });
    });
  },
};
