import { request } from "../../../api/request";
import {
  DATABASE_ARGUMENT,
  FIELD_ARGUMENT,
  TABLE_ARGUMENT,
} from "../../../databases/database-arguments";
import { describeField } from "../../../databases/describe-field";
import { readFieldPath } from "../../../databases/read-field-path";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases fields get`. */
export const databasesFieldsGet: Command = {
  path: ["databases", "fields", "get"],
  summary: "Show one field by its full key",
  example: "agenticid databases fields get dbs_abc123 orders contact_email__email",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, FIELD_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = readFieldPath(context);
    const answer = await request(context, "GET /v1/databases/{id}/tables/{table}/fields/{field}", {
      path,
    });
    showAnswer(context, answer, () => describeField(answer.field));
  },
};
