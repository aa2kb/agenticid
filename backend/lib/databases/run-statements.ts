import { ApiProblemError } from "../api/problem";
import { D1Error } from "./d1-error";
import type { Ready } from "./ready";
import type { Row, Statement } from "./store";

type Refusal = { pattern: RegExp; code: string; message: string };

const MAX_REASON = 200;

/** What SQLite says when it refuses a statement, and the 409 the API answers with. The first match counts. */
const REFUSALS: readonly Refusal[] = [
  {
    pattern:
      /_ag_meta\.version|NOT NULL constraint failed: _ag_meta|no such (?:table|column)|has no column/i,
    code: "schema_changed",
    message: "The schema changed while you were saving. Reload and try again",
  },
  {
    pattern: /FOREIGN KEY/i,
    code: "relation_violation",
    message: "A relation points to a row that does not exist, or a row that other rows still use",
  },
  {
    pattern: /UNIQUE constraint failed: _ag_(?:tables|fields)/i,
    code: "name_taken",
    message: "That name is already used here",
  },
];

/** Turns a refusal from D1 into the API's answer. */
function describeRefusal({ kind, message }: D1Error): ApiProblemError {
  if (kind === "platform") {
    return new ApiProblemError(
      503,
      "database_unavailable",
      "The database could not be reached right now. Try again",
    );
  }
  const known = REFUSALS.find(({ pattern }) => pattern.test(message));
  if (known) return new ApiProblemError(409, known.code, known.message);
  const reason = message.slice(0, MAX_REASON);
  return new ApiProblemError(409, "conflict", `The database refused the change: ${reason}`);
}

/** Runs the statements as one transaction. One result list of rows per statement. */
export async function runStatements(
  { store, uuid }: Pick<Ready, "store" | "uuid">,
  statements: Statement[],
): Promise<Row[][]> {
  try {
    return await store.batch(uuid, statements);
  } catch (error) {
    throw error instanceof D1Error ? describeRefusal(error) : error;
  }
}
