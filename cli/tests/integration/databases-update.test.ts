/** An update of a database never replaces a newer edit. */
import { expect, it } from "vitest";

import type { Answer, Answers } from "../support/create-fake-api";
import { createTerminal } from "../support/create-terminal";
import { signedIn } from "../support/sample-agent";

const ROW = "PATCH /v1/databases/dbs_1/tables/orders/rows/rec_1";
const TABLE = "PATCH /v1/databases/dbs_1/tables/orders";
const UPDATE_ROW = "rows update dbs_1 orders rec_1 --set units__integer=14";
const UPDATE_FIELD = "fields update dbs_1 orders units__integer";

const table = {
  key: "orders",
  label: "Customer orders",
  updatedAt: 1_765_540_800_001,
  fields: [],
};
const field = {
  key: "units__integer",
  name: "units",
  type: "integer",
  label: "Units",
  required: false,
  default: null,
  settings: {},
  updatedAt: 1_765_540_800_001,
};
const impact = { rows: 0, invalid: 0, rewrites: 0, samples: [] };
const answers: Answers = {
  [ROW]: { body: { row: { id: "rec_1", version: 2, data: { units__integer: 14 } } } },
  [TABLE]: { body: { table } },
  [`${TABLE}/fields/units__integer`]: { body: { field, impact, applied: true } },
};

/** Runs a command that must be refused before anything is sent, and returns its error. */
async function runRefused(line: string): Promise<unknown> {
  const terminal = createTerminal({ env: signedIn, answers });
  expect(await terminal.run(`databases ${line}`), line).toBe(1);
  expect(terminal.error()).toHaveProperty("code", "usage");
  expect(terminal.seen, "nothing is sent").toEqual([]);
  expect(terminal.out()).toBe("");
  return terminal.error();
}

/** Runs a command that must succeed, and returns the bodies it sent. */
async function runAccepted(line: string): Promise<readonly unknown[]> {
  const terminal = createTerminal({ env: signedIn, answers });
  expect(await terminal.run(`databases ${line}`), line).toBe(0);
  return terminal.seen.map((request) => request.body);
}

it("rows update without --version is a usage error that sends nothing, and says where the version comes from", async () => {
  expect(await runRefused(UPDATE_ROW)).toHaveProperty(
    "message",
    expect.stringMatching(
      /--version is required.*`databases rows get`.*`version`.*never replaces a newer edit/u,
    ),
  );
});

it("tables update and fields update without --updated-at are usage errors that send nothing", async () => {
  expect(await runRefused('tables update dbs_1 orders --label "Customer orders"')).toHaveProperty(
    "message",
    expect.stringMatching(/--updated-at is required.*`databases tables get`/u),
  );
  expect(await runRefused(`${UPDATE_FIELD} --label Units`)).toHaveProperty(
    "message",
    expect.stringMatching(/--updated-at is required.*`databases fields get`.*--preview/u),
  );
  // Also when a default would need a lookup first.
  expect(await runRefused(`${UPDATE_FIELD} --default 3`)).toHaveProperty(
    "message",
    expect.stringMatching(/--updated-at is required/u),
  );
});

it("sends the number as given, and a preview needs no --updated-at", async () => {
  expect(await runAccepted(`${UPDATE_ROW} --version 1`)).toEqual([
    { data: { units__integer: 14 }, version: 1 },
  ]);
  const renameTable = 'tables update dbs_1 orders --label "Customer orders"';
  expect(await runAccepted(`${renameTable} --updated-at 1765540800000`)).toEqual([
    { label: "Customer orders", updatedAt: 1_765_540_800_000 },
  ]);
  expect(await runAccepted(`${UPDATE_FIELD} --label Units --updated-at 1765540800000`)).toEqual([
    { label: "Units", updatedAt: 1_765_540_800_000 },
  ]);
  expect(await runAccepted(`${UPDATE_FIELD} --type decimal --preview`)).toEqual([
    { type: "decimal", preview: true },
  ]);
  const notNumber = createTerminal({ env: signedIn, answers });
  const line = "databases tables update dbs_1 orders --label X --updated-at soon";
  expect(await notNumber.run(line)).toBe(1);
  expect(notNumber.seen).toEqual([]);
});

it("prints the server's 428 and 409 as they are and exits 3", async () => {
  const conflict =
    "Someone changed this row (it is now at version 3). Reload it and apply your change again";
  for (const [status, code, message] of [
    [409, "version_conflict", conflict],
    [428, "version_required", "Send the row's version"],
  ] as const) {
    const answer: Answer = { status, body: { error: { code, message } } };
    const terminal = createTerminal({ env: signedIn, answers: { [ROW]: answer } });
    expect(await terminal.run(`databases ${UPDATE_ROW} --version 1`)).toBe(3);
    expect(terminal.error()).toEqual({ code, message });
    expect(terminal.out()).toBe("");
  }
  // A refusal without a body (a proxy in between) is still an error with the status.
  const bare = createTerminal({
    env: signedIn,
    answers: { [TABLE]: { status: 428, body: "no json" } },
  });
  const line = "databases tables update dbs_1 orders --label X --updated-at 1";
  expect(await bare.run(line)).toBe(3);
  expect(bare.error()).toHaveProperty("code", "http_428");
});
