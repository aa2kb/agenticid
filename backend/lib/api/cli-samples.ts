/**
 * The command-line equivalent of every public API operation: the single source of truth for the `x-codeSamples` of
 * /v1/openapi.json (and /api/openapi.json), which the API reference (https://agenticid.cloud/docs/api-reference) shows
 * next to the HTTP examples.
 *
 * To add a CLI sample when you add an API operation:
 *   1. Add (or find) the command in cli/src/commands.ts.
 *   2. Add `"METHOD /v1/path": [<command line>]` to its area in cli-samples/, with the path exactly as OpenAPI lists it (`{id}` style).
 *   3. `pnpm exec vitest run backend/lib/api/cli-samples.test.ts` fails until every operation has a sample (or a named
 *      entry in PARITY_GAPS) and every command line names a real command and real flags of the CLI registry.
 * The command-line reference (https://agenticid.cloud/docs/cli) is generated from cli/src/commands.ts at build time and
 * also lists, per command, the operations that point to it here.
 */

import { AGENT_SAMPLES } from "./cli-samples/agents";
import { CALENDAR_SAMPLES } from "./cli-samples/calendar";
import type { CliSamples } from "./cli-samples/cli-samples-type";
import { DATABASE_TABLE_SAMPLES } from "./cli-samples/database-tables";
import { DATABASE_SAMPLES } from "./cli-samples/databases";
import { DRIVE_SAMPLES } from "./cli-samples/drives";
import { ITEM_SAMPLES } from "./cli-samples/items";
import { KEY_SAMPLES } from "./cli-samples/keys";
import { MAIL_SAMPLES } from "./cli-samples/mail";
import { REPO_SAMPLES } from "./cli-samples/repos";
import { TASK_SAMPLES } from "./cli-samples/tasks";
import { TEAM_SAMPLES } from "./cli-samples/teams";
import { WORKSPACE_SAMPLES } from "./cli-samples/workspace";

export const CLI_SAMPLES: CliSamples = {
  ...WORKSPACE_SAMPLES,
  ...REPO_SAMPLES,
  ...AGENT_SAMPLES,
  ...TEAM_SAMPLES,
  ...KEY_SAMPLES,
  ...DRIVE_SAMPLES,
  ...CALENDAR_SAMPLES,
  ...ITEM_SAMPLES,
  ...TASK_SAMPLES,
  ...DATABASE_SAMPLES,
  ...DATABASE_TABLE_SAMPLES,
  ...MAIL_SAMPLES,
};

/**
 * Parity gaps, to close: operations of the public API that have no command in the CLI. They carry no sample, so the
 * API reference never shows a command that does not exist. Empty today: the CLI covers every operation. Add an entry
 * here only as a named, temporary exception; the test fails when an entry has a sample, or is not an operation of
 * the API any more.
 */
export const PARITY_GAPS: Readonly<Record<string, string>> = {};
