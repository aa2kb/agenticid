import { request } from "../../../api/request";
import {
  DATABASE_ARGUMENT,
  FIELD_ARGUMENT,
  TABLE_ARGUMENT,
} from "../../../databases/database-arguments";
import { readFieldPath } from "../../../databases/read-field-path";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases fields archive`. */
export const databasesFieldsArchive: Command = {
  path: ["databases", "fields", "archive"],
  summary: "Archive a field (Owner); its values are kept",
  example: "agenticid databases fields archive dbs_abc123 orders contact_email__email",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, FIELD_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(
      context,
      "POST /v1/databases/{id}/tables/{table}/fields/{field}/archive",
      { path: readFieldPath(context) },
    );
    showAnswer(context, answer, () => `Archived ${answer.field.key}\n`);
  },
};
