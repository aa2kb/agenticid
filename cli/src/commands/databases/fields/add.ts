import { FIELD_TYPES } from "@/lib/databases/field-types";

import { request } from "../../../api/request";
import { checkPlainName } from "../../../databases/check-plain-name";
import { DATABASE_ARGUMENT, TABLE_ARGUMENT } from "../../../databases/database-arguments";
import { describeField } from "../../../databases/describe-field";
import { SETTINGS_FLAGS, readSettings } from "../../../databases/read-settings";
import { readTablePath } from "../../../databases/read-table-path";
import { readTypedValue } from "../../../databases/read-typed-value";
import { readSwitch } from "../../../flags/read-switch";
import { readText } from "../../../flags/read-text";
import { requireText } from "../../../flags/require-text";
import { showAnswer } from "../../../output/show-answer";
import type { Command, Context } from "../../../types";

function readDefault(
  context: Context,
  type: string,
): ReturnType<typeof readTypedValue> | undefined {
  const text = readText(context, "default");
  return text === undefined ? undefined : readTypedValue(type, text);
}

/** `agenticid databases fields add`. */
export const databasesFieldsAdd: Command = {
  path: ["databases", "fields", "add"],
  summary: "Add a field from a bare name and a type (Owner); its full key is <name>__<type suffix>",
  example:
    "agenticid databases fields add dbs_abc123 orders --name contact_email --type email --required",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: [
    {
      name: "name",
      type: "string",
      description:
        "The bare name: lower case letters, digits and single underscores. Never the type suffix; `__` is refused",
    },
    { name: "type", type: "string", description: `The type: ${FIELD_TYPES.join(", ")}` },
    {
      name: "label",
      type: "string",
      description: "What the console shows (default: made from the name)",
    },
    {
      name: "required",
      type: "boolean",
      description: "Every row needs a value (existing rows need a default)",
    },
    {
      name: "default",
      type: "string",
      description: "The value new rows take when none is given",
    },
    ...SETTINGS_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const name = requireText(context, "name");
    const type = requireText(context, "type");
    checkPlainName(name, "field");
    const answer = await request(context, "POST /v1/databases/{id}/tables/{table}/fields", {
      path: readTablePath(context),
      body: {
        name,
        type,
        label: readText(context, "label"),
        required: readSwitch(context, "required"),
        default: readDefault(context, type),
        settings: readSettings(context),
      },
    });
    const { field } = answer;
    showAnswer(context, answer, () => `Added ${field.key}\n${describeField(field)}`);
  },
};
