/** An identity of one workspace can neither see nor reach what belongs to another. */
import { beforeEach, expect, it, vi } from "vitest";

import { addRow } from "@/server/databases/add-row";
import { archiveRow } from "@/server/databases/archive-row";
import { databaseInfo } from "@/server/databases/database-info";
import { getRow } from "@/server/databases/get-row";
import { listDatabases } from "@/server/databases/list-databases";
import { listRows } from "@/server/databases/list-rows";
import { listTables } from "@/server/databases/list-tables";
import { updateRow } from "@/server/databases/update-row";

import { memoryD1 } from "../../tests/support/memory-d1";
import { refusal } from "../../tests/support/refusal";
import { seedSharedOrders } from "../../tests/support/shared-orders";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const hidden = { status: 404 };

beforeEach(() => {
  installDatabases(memoryD1());
});

it("hides the database, its tables and its rows from another workspace's agent", async () => {
  const { other, orders, row } = await seedSharedOrders();
  const { databaseId } = orders;
  const active = await listDatabases(other.ann);
  expect(active.map(({ id }) => id)).not.toContain(databaseId);
  const archived = await listDatabases(other.ann, { archived: true });
  expect(archived.map(({ id }) => id)).not.toContain(databaseId);
  expect(await refusal(databaseInfo(other.ann, databaseId))).toMatchObject(hidden);
  expect(await refusal(listTables(other.ann, databaseId))).toMatchObject(hidden);
  expect(await refusal(listRows(other.ann, orders, {}))).toMatchObject(hidden);
  expect(await refusal(getRow(other.ann, { ...orders, row: row.id }))).toMatchObject(hidden);
});

it("refuses new rows, edits and archiving from another workspace", async () => {
  const { team, other, orders, row } = await seedSharedOrders();
  const target = { ...orders, row: row.id };
  const change = { data: { customer__text: "x" } };
  expect(await refusal(addRow(other.ann, orders, change))).toMatchObject(hidden);
  const edit = updateRow(other.ann, target, { ...change, version: row.version });
  expect(await refusal(edit)).toMatchObject(hidden);
  expect(await refusal(archiveRow(other.ann, target))).toMatchObject(hidden);
  const after = await getRow(team.ann, target);
  expect(after.data.customer__text).toBe("secret");
  expect(after.version).toBe(row.version);
});

it("refuses the people of another workspace as well", async () => {
  const { other, orders } = await seedSharedOrders();
  const people = [
    { ...other.ann, userId: other.pat },
    { ...other.bob, userId: other.quinn },
  ];
  for (const person of people) {
    expect(await refusal(databaseInfo(person, orders.databaseId))).toMatchObject(hidden);
  }
});

it("answers the same for a database of another workspace as for a missing one", async () => {
  const { other, orders } = await seedSharedOrders();
  const denied = await refusal(databaseInfo(other.ann, orders.databaseId));
  const missing = await refusal(databaseInfo(other.ann, "dbs_does_not_exist"));
  expect(denied).toMatchObject(hidden);
  expect(denied.code).toBe(missing.code);
  expect(denied.message).toBe(missing.message);
});
