import type { DatabaseFieldUpdateResult } from "@/lib/api/operations";
import { FIELD_TYPES } from "@/lib/databases/field-types";

import type { OperationBody } from "../../../api/operation-input";
import { request } from "../../../api/request";
import { checkPlainName } from "../../../databases/check-plain-name";
import {
  DATABASE_ARGUMENT,
  FIELD_ARGUMENT,
  TABLE_ARGUMENT,
} from "../../../databases/database-arguments";
import { describeField } from "../../../databases/describe-field";
import { readFieldPath } from "../../../databases/read-field-path";
import { SETTINGS_FLAGS, readSettings } from "../../../databases/read-settings";
import { readTypedValue } from "../../../databases/read-typed-value";
import { isOn } from "../../../flags/is-on";
import { readNumber } from "../../../flags/read-number";
import { readSwitch } from "../../../flags/read-switch";
import { readText } from "../../../flags/read-text";
import { requireNumber } from "../../../flags/require-number";
import { usageError } from "../../../flags/usage-error";
import { showAnswer } from "../../../output/show-answer";
import type { Command, Context } from "../../../types";

const UPDATE = "PATCH /v1/databases/{id}/tables/{table}/fields/{field}";
const NO_VERSION =
  "read the field's updated-at with `databases fields get` (shown as `Updated-at`, `updatedAt` in --json) and pass it back, so this change never replaces a newer one. Only --preview can go without it";

/** Checks the flags that go together before anything is sent. */
function checkFlags(context: Context): void {
  checkPlainName(readText(context, "name") ?? "", "field");
  if (isOn(context, "required") && isOn(context, "optional")) {
    throw usageError("Give --required or --optional, not both");
  }
}

function readVersion(context: Context): number | undefined {
  return isOn(context, "preview")
    ? readNumber(context, "updated-at")
    : requireNumber(context, "updated-at", NO_VERSION);
}

/** The type of the field after the change: the new one, or the one it has now. */
async function readType(context: Context): Promise<string> {
  const given = readText(context, "type");
  if (given !== undefined) return given;
  const path = readFieldPath(context);
  const { field } = await request(context, "GET /v1/databases/{id}/tables/{table}/fields/{field}", {
    path,
  });
  return field.type;
}

async function readDefault(
  context: Context,
): Promise<ReturnType<typeof readTypedValue> | undefined> {
  const text = readText(context, "default");
  return text === undefined ? undefined : readTypedValue(await readType(context), text);
}

async function readChange(context: Context): Promise<OperationBody<typeof UPDATE>> {
  checkFlags(context);
  const updatedAt = readVersion(context);
  return {
    name: readText(context, "name"),
    type: readText(context, "type"),
    label: readText(context, "label"),
    required: isOn(context, "optional") ? false : readSwitch(context, "required"),
    default: await readDefault(context),
    settings: readSettings(context),
    clearInvalid: readSwitch(context, "clear-invalid"),
    preview: readSwitch(context, "preview"),
    updatedAt,
  };
}

function describeChange({ applied, field, impact }: DatabaseFieldUpdateResult): string {
  const { rows, invalid, rewrites, samples } = impact;
  const listed = samples.map(
    ({ id, value, message }) => `  ${id}  ${JSON.stringify(value)}  ${message}\n`,
  );
  return [
    `${applied ? "Changed" : "Preview, nothing changed"}: ${field.key}\n`,
    `Impact   ${rows} rows, ${invalid} cannot be converted, ${rewrites} rewritten\n`,
    ...listed,
    describeField(field),
  ].join("");
}

/** `agenticid databases fields update`. */
export const databasesFieldsUpdate: Command = {
  path: ["databases", "fields", "update"],
  summary:
    "Rename a field, change its type, label, rules or default (Owner); --preview only reports the effect on the rows",
  example:
    "agenticid databases fields update dbs_abc123 orders units__integer --type decimal --updated-at 1765540800000",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, FIELD_ARGUMENT],
  flags: [
    {
      name: "name",
      type: "string",
      description: "The new bare name (never with `__`); the full key changes with it",
    },
    {
      name: "type",
      type: "string",
      description: `The new type: ${FIELD_TYPES.join(", ")}. Values are converted; the ones that cannot be are reported first`,
    },
    { name: "label", type: "string", description: "The new label" },
    {
      name: "required",
      type: "boolean",
      description: "Every row needs a value (--optional to allow empty)",
    },
    { name: "optional", type: "boolean", description: "Rows may leave the field empty" },
    { name: "default", type: "string", description: "The new default value (`null` removes it)" },
    ...SETTINGS_FLAGS,
    {
      name: "clear-invalid",
      type: "boolean",
      description: "Empty the values that cannot be converted instead of refusing the change",
    },
    {
      name: "preview",
      type: "boolean",
      description:
        "Only report what would change (rows, invalid values, samples); change nothing. Needs no --updated-at",
    },
    {
      name: "updated-at",
      type: "number",
      description:
        "The field's updated-at you read with `fields get`. Required unless --preview; a different current value is refused (409 version_conflict)",
    },
  ],
  auth: true,
  run: async (context) => {
    const body = await readChange(context);
    const answer = await request(context, UPDATE, { path: readFieldPath(context), body });
    showAnswer(context, answer, () => describeChange(answer));
  },
};
