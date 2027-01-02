import { FIELD_TYPES } from "@/lib/databases/field-types";

import { requestUnchecked } from "../../../api/request-unchecked";
import { checkPlainName } from "../../../databases/check-plain-name";
import { DATABASE_ARGUMENT } from "../../../databases/database-arguments";
import { describeTable } from "../../../databases/describe-table";
import { readFirstFields } from "../../../databases/read-first-fields";
import { readArgument } from "../../../flags/read-argument";
import { readText } from "../../../flags/read-text";
import { requireText } from "../../../flags/require-text";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases tables create`. */
export const databasesTablesCreate: Command = {
  path: ["databases", "tables", "create"],
  summary: "Create a table, with its first fields if you like (Owner)",
  example:
    "agenticid databases tables create dbs_abc123 --key orders --label Orders --field customer:short_text:required --field units:integer",
  positionals: [DATABASE_ARGUMENT],
  flags: [
    {
      name: "key",
      type: "string",
      description:
        "The table's name: lower case letters, digits and single underscores, never `__`",
    },
    {
      name: "label",
      type: "string",
      description: "What the console shows (default: made from the key)",
    },
    {
      name: "field",
      type: "repeat",
      description: `A first field, <name>:<type>[:required] (repeat the flag). Types: ${FIELD_TYPES.join(", ")}. For choices or relations use --fields-json`,
    },
    {
      name: "fields-json",
      type: "string",
      description:
        'The first fields as a JSON list, like \'[{"name":"status","type":"single_select","settings":{"options":[{"key":"new","label":"New"}]}}]\'',
    },
  ],
  auth: true,
  run: async (context) => {
    const key = requireText(context, "key");
    checkPlainName(key, "table");
    const answer = await requestUnchecked(context, "POST /v1/databases/{id}/tables", {
      path: { id: readArgument(context, 0) },
      body: { key, label: readText(context, "label"), fields: readFirstFields(context) },
    });
    const { table } = answer;
    showAnswer(context, answer, () => `Created table ${table.key}\n${describeTable(table)}`);
  },
};
