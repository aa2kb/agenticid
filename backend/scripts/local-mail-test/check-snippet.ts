import { z } from "zod";

import { CheckFailureError } from "./check-failure-error.ts";

const EXPECTED = "Code 1234 & done";

const rowsSchema = z.array(z.object({ snippet: z.string().nullable() }));

/** Checks that the HTML mail was indexed as its words only. Returns the line to report. */
export function checkSnippet(rows: readonly unknown[]): string {
  const snippet = rowsSchema.parse(rows)[0]?.snippet ?? "-";
  if (snippet !== EXPECTED) {
    throw new CheckFailureError(`FAIL: HTML snippet is '${snippet}'`, { isWorkerFailure: false });
  }
  return "PASS: HTML mail indexed as its words only";
}
