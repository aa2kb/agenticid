import { expect, it } from "vitest";

import type { Answers } from "../support/create-fake-api";
import { createTerminal } from "../support/create-terminal";
import { signedIn } from "../support/sample-agent";

const TABLES = "GET /v1/databases/dbs_1/tables";

const field = {
  key: "units__integer",
  name: "units",
  type: "integer",
  label: "Units",
  required: false,
  default: null,
  settings: {},
  archived: false,
  updatedAt: 1_765_540_800_123,
};
const table = {
  key: "orders",
  label: "Orders",
  archived: false,
  updatedAt: 1_765_540_800_456,
  fields: [field],
};
const row = { id: "rec_1", version: 7, archivedAt: null, data: { units__integer: 14 } };
const answers: Answers = {
  [TABLES]: { body: { tables: [table] } },
  [`${TABLES}/orders`]: { body: { table } },
  [`${TABLES}/orders/fields`]: { body: { fields: [field] } },
  [`${TABLES}/orders/fields/units__integer`]: { body: { field } },
  [`${TABLES}/orders/rows/rec_1`]: { body: { row } },
};

it("shows updatedAt and version in the readable output so they can be copied", async () => {
  const readTable = async (line: string): Promise<string> => {
    const terminal = createTerminal({ env: signedIn, tty: true, answers });
    expect(await terminal.run(`databases ${line}`)).toBe(0);
    return terminal.out();
  };
  expect(await readTable("tables list dbs_1")).toMatch(/UPDATED-AT[\s\S]*1765540800456/u);
  expect(await readTable("tables get dbs_1 orders")).toContain("Updated-at 1765540800456");
  expect(await readTable("fields list dbs_1 orders")).toMatch(/UPDATED-AT[\s\S]*1765540800123/u);
  expect(await readTable("fields get dbs_1 orders units__integer")).toContain(
    "Updated-at 1765540800123",
  );
  expect(await readTable("rows get dbs_1 orders rec_1")).toContain("(version 7");
});
