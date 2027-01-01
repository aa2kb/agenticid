import { request } from "../../../api/request";
import { DATABASE_ARGUMENT, TABLE_ARGUMENT } from "../../../databases/database-arguments";
import { FIELD_HEADER, drawField } from "../../../databases/draw-field";
import { readTablePath } from "../../../databases/read-table-path";
import { isOn } from "../../../flags/is-on";
import { drawList } from "../../../output/draw-list";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases fields list`. */
export const databasesFieldsList: Command = {
  path: ["databases", "fields", "list"],
  summary: "List a table's fields",
  example: "agenticid databases fields list dbs_abc123 orders",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: [{ name: "archived", type: "boolean", description: "Include archived fields" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/databases/{id}/tables/{table}/fields", {
      path: readTablePath(context),
      query: { archived: isOn(context, "archived") ? "true" : undefined },
    });
    showAnswer(context, answer, () => {
      const rows = answer.fields.map((field) => drawField(field));
      return drawList({ rows, header: FIELD_HEADER, empty: "No fields" });
    });
  },
};
