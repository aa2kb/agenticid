import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import type * as orm from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll } from "vitest";

import * as schema from "../../db/schema";

const dir = path.resolve(import.meta.dirname, "../../db/migrations");
const migrations = readdirSync(dir)
  .filter((file) => file.endsWith(".sql"))
  .toSorted()
  .map((file) => readFileSync(path.join(dir, file), "utf8"));

type TestDb = NodePgDatabase<typeof schema> & { $client: Pool };

/** Vitest shows the shell's settings as `import.meta.env`. Only a server on this computer is accepted. */
function localPostgres(): string {
  const address: unknown = import.meta.env.TEST_POSTGRES_URL;
  if (
    typeof address !== "string" ||
    address === "" ||
    !["127.0.0.1", "localhost"].includes(new URL(address).hostname)
  ) {
    throw new Error("Point TEST_POSTGRES_URL at a disposable local PostgreSQL server");
  }
  return address;
}

/** A fresh schema per suite, never a shared or deployed database. */
export async function createTestDb(): Promise<{ db: TestDb; client: Pool }> {
  const connectionString = localPostgres();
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

/** Module replacement for void/db. */
export async function voidDbMock(): Promise<typeof orm & { db: TestDb }> {
  return { ...(await import("drizzle-orm")), db: (await createTestDb()).db };
}
