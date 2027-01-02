import "./setup";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { databaseOutput as output } from "../../../../support/database-output";
import { api } from "../../../../support/teams-world";
import type { World } from "../../../../support/teams-world";
import { databasesCli, databasesText } from "./databases-cli";
import { itemsDatabase } from "./items-database";

type Table = ReturnType<typeof output.table>;
type Row = ReturnType<typeof output.row>;
/** One table with the integer field `n` and one row, and what was read of them before anyone changed them. */
type Versioned = {
  world: World;
  id: string;
  urls: { table: string; field: string; row: string };
  table: Table;
  row: Row;
};

async function versionedRow(name: string): Promise<Versioned> {
  const { world, id, itemsUrl } = await itemsDatabase(name, [{ name: "n", type: "integer" }]);
  const data = { n__integer: 1 };
  const row = output.row(await api(world.ann, "POST", `${itemsUrl}/rows`, { data }));
  const table = output.table(await api(world.ann, "GET", itemsUrl));
  const field = `${itemsUrl}/fields/n__integer`;
  return {
    world,
    id,
    urls: { table: itemsUrl, field, row: `${itemsUrl}/rows/${row.id}` },
    table,
    row,
  };
}

const fieldOf = (table: Table): Table["fields"][number] | undefined =>
  table.fields.find(({ key }) => key === "n__integer");
const fieldStampOf = (table: Table): number => z.number().parse(fieldOf(table)?.updatedAt);

/** A row without a version: 428 on the API, a usage error that explains itself on the CLI, and the row as it was. */
async function checkRowNeedsVersion({ world, id, urls, row }: Versioned): Promise<void> {
  const viaApi = await api(world.ann, "PATCH", urls.row, { data: { n__integer: 2 } });
  expect(viaApi).toMatchObject({ ok: false, status: 428, code: "version_required" });
  const update = `rows update ${id} items ${row.id} --set n__integer=2`;
  const viaCli = await databasesCli(world.ann, update);
  expect(viaCli).toMatchObject({ ok: false, code: "usage", exit: 1 });
  const missingVersion = output.message(viaCli);
  expect(missingVersion).toMatch(/--version is required/);
  expect(missingVersion).toMatch(/rows get/);
  expect(missingVersion).toMatch(/never replaces a newer edit/);
  const now = output.row(await api(world.ann, "GET", urls.row));
  expect(now).toMatchObject({ version: 1, data: { n__integer: 1 } });
}

/** A table label and a field without updatedAt are refused the same way; a preview needs none. */
async function checkLabelsNeedUpdatedAt({ world, id, urls, table }: Versioned): Promise<void> {
  const required = { status: 428, code: "version_required" };
  const usage = { ok: false, code: "usage", exit: 1 };
  expect(await api(world.ann, "PATCH", urls.table, { label: "Things" })).toMatchObject(required);
  const tableCli = await databasesCli(world.ann, `tables update ${id} items --label Things`);
  expect(tableCli).toMatchObject(usage);
  expect(output.message(tableCli)).toMatch(/--updated-at is required.*tables get/);
  expect(await api(world.ann, "PATCH", urls.field, { label: "Count" })).toMatchObject(required);
  const updateField = `fields update ${id} items n__integer --label Count`;
  const fieldCli = await databasesCli(world.ann, updateField);
  expect(fieldCli).toMatchObject(usage);
  expect(output.message(fieldCli)).toMatch(/--updated-at is required.*fields get/);
  const preview = await api(world.ann, "PATCH", urls.field, { label: "Count", preview: true });
  expect(preview).toMatchObject({ ok: true });
  expect(await databasesCli(world.ann, `${updateField} --preview`)).toMatchObject({ ok: true });
  const unchanged = output.table(await api(world.ann, "GET", urls.table));
  expect(unchanged.label).toBe(table.label);
  expect(unchanged.updatedAt).toBe(table.updatedAt);
  expect(fieldOf(unchanged)).toEqual(fieldOf(table));
}

/** The numbers as read go through; a second client holding the old numbers gets a conflict on both interfaces. */
async function checkOldNumbersConflict({ world, id, urls, row, table }: Versioned): Promise<void> {
  const fieldStamp = fieldStampOf(table);
  const updates = {
    row: (count: number) =>
      `rows update ${id} items ${row.id} --set n__integer=${count} --version ${row.version}`,
    table: (label: string) =>
      `tables update ${id} items --label ${label} --updated-at ${table.updatedAt}`,
    field: (label: string) =>
      `fields update ${id} items n__integer --label ${label} --updated-at ${fieldStamp}`,
  };
  expect((await databasesCli(world.ann, updates.row(5))).ok).toBe(true);
  expect((await databasesCli(world.ann, updates.table("Things"))).ok).toBe(true);
  expect((await databasesCli(world.ann, updates.field("Count"))).ok).toBe(true);
  const conflict = { ok: false, code: "version_conflict", exit: 3 };
  const lateRow = await databasesCli(world.ann, updates.row(6));
  expect(lateRow).toMatchObject(conflict);
  const change = { data: { n__integer: 6 }, version: row.version };
  const served = await api(world.ann, "PATCH", urls.row, change);
  expect(output.message(lateRow)).toBe(output.message(served));
  expect(await databasesCli(world.ann, updates.table("Late"))).toMatchObject(conflict);
  expect(await databasesCli(world.ann, updates.field("Late"))).toMatchObject(conflict);
}

describe("the CLI on its own", () => {
  it("never replaces a newer edit: no version is 428 on the API and a usage error on the CLI, and nothing changes either way", async () => {
    const versioned = await versionedRow("Versions");
    await checkRowNeedsVersion(versioned);
    await checkLabelsNeedUpdatedAt(versioned);
    await checkOldNumbersConflict(versioned);
    const { world, urls } = versioned;
    const row = output.row(await api(world.ann, "GET", urls.row));
    expect(row).toMatchObject({ version: 2, data: { n__integer: 5 } });
    const after = output.table(await api(world.ann, "GET", urls.table));
    expect(after.label).toBe("Things");
    expect(fieldOf(after)).toMatchObject({ label: "Count" });
  });

  it("shows the version and updatedAt a person needs to copy", async () => {
    const { world, id, table, row } = await versionedRow("Copyable");
    // The JSON output carries what the API sends.
    const tableJson = await databasesCli(world.ann, `tables get ${id} items`);
    expect(output.table(tableJson).updatedAt).toBe(table.updatedAt);
    const fieldJson = await databasesCli(world.ann, `fields get ${id} items n__integer`);
    expect(output.field(fieldJson).updatedAt).toBe(table.fields[0]?.updatedAt);
    const text = (line: string): Promise<string> => databasesText(world.ann, line);
    const stamp = String(table.updatedAt);
    const fieldStamp = String(fieldStampOf(table));
    expect(await text(`tables get ${id} items`)).toContain(`Updated-at ${stamp}`);
    expect(await text(`tables list ${id}`)).toMatch(new RegExp(`UPDATED-AT[\\s\\S]*${stamp}`));
    expect(await text(`tables get ${id} items`)).toContain(fieldStamp);
    expect(await text(`fields get ${id} items n__integer`)).toContain(`Updated-at ${fieldStamp}`);
    expect(await text(`fields list ${id} items`)).toMatch(
      new RegExp(`UPDATED-AT[\\s\\S]*${fieldStamp}`),
    );
    expect(await text(`rows get ${id} items ${row.id}`)).toContain("(version 1");
    expect(await text(`rows list ${id} items`)).toMatch(/VER/);
  });
});
