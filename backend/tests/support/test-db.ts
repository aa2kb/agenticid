import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll } from "vitest";

import * as schema from "../../db/schema";

const dir = path.resolve(import.meta.dirname, "../../db/migrations");
const migrations = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(path.join(dir, f), "utf8"));

/** A fresh schema per suite, never a shared or deployed database. */
export async function createTestDb() {
  const connectionString = process.env.TEST_POSTGRES_URL;
  if (
    !connectionString ||
    !["127.0.0.1", "localhost"].includes(new URL(connectionString).hostname)
  ) {
    throw new Error("Point TEST_POSTGRES_URL at a disposable local PostgreSQL server");
  }
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  const client = new Pool({
    connectionString,
    max: 4,
    options: `-c search_path=${name} -c client_min_messages=warning`,
  });
  afterAll(async () => {
    try {
      await client.query(`DROP SCHEMA IF EXISTS ${name} CASCADE`);
    } finally {
      await client.end();
    }
  });
  await client.query(`CREATE SCHEMA ${name}`);
  for (const migration of migrations) await client.query(migration);
  return { db: drizzle(client, { schema }), client };
}

export async function voidDbMock() {
  return { ...(await import("drizzle-orm")), db: (await createTestDb()).db };
}
