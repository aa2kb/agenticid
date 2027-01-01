import * as schema from "@schema";
import { getTableName, is, Table } from "drizzle-orm";
import { expect } from "vitest";
import { db } from "void/db";

import type { MemoryD1 } from "../../../support/memory-d1";

/** Snapshot every exported table independent of query order. */
export async function snapshot(): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  for (const table of Object.values(schema)) {
    if (!is(table, Table)) continue;
    const rows = await db.select().from(table);
    result.set(getTableName(table), rows.map((row) => JSON.stringify(row)).toSorted());
  }
  expect(result.size).toBe(42);
  return result;
}

/** Include the customer databases as well as the hosted database. */
export function customerData(customer: MemoryD1): unknown[][] {
  return [...customer.databases.values()].map(({ sqlite }) =>
    sqlite
      .prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name")
      .all()
      .map(({ name }) => [
        name,
        sqlite.prepare(`SELECT * FROM "${String(name).replaceAll('"', '""')}"`).all(),
      ]),
  );
}
