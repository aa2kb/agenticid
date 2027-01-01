/** An in-memory D1 per database for tests: node:sqlite files in memory, one transaction per batch, like D1's batch. */
import { DatabaseSync } from "node:sqlite";

import { D1Error } from "@/server/databases/d1-error";
import type { DatabaseStore, Row, Statement } from "@/server/databases/store";

const PAGE_BYTES = 4096;
const READS = [/^\s*(select|with|pragma)/i, /\breturning\b/i];

type Failures = { times: number };

/** The store, with what a test may look at or make fail. */
export type MemoryD1 = DatabaseStore & {
  databases: Map<string, { name: string; sqlite: DatabaseSync }>;
  creates: string[];
  /** Fail the next create calls (a number: how many). */
  failCreate: Failures;
  /** Fail the next batch calls, of any database. */
  failBatch: Failures;
  sqlite: (uuid: string) => DatabaseSync;
  setSize: (uuid: string, bytes: number) => void;
  failSize: boolean;
};

function failWhenAsked(failures: Failures, action: string): void {
  if (failures.times === 0) return;
  failures.times -= 1;
  throw new D1Error(`Cloudflare D1 refused ${action} (500)`, "platform");
}

function addDatabase(databases: MemoryD1["databases"], name: string): string {
  const uuid = crypto.randomUUID();
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  databases.set(uuid, { name, sqlite });
  return uuid;
}

function runStatement(sqlite: DatabaseSync, { sql, params = [] }: Statement): Row[] {
  const prepared = sqlite.prepare(sql);
  if (READS.some((read) => read.test(sql))) return prepared.all(...params) as Row[];
  prepared.run(...params);
  return [];
}

function runTransaction(sqlite: DatabaseSync, statements: readonly Statement[]): Row[][] {
  sqlite.exec("BEGIN");
  try {
    const results = statements.map((statement) => runStatement(sqlite, statement));
    sqlite.exec("COMMIT");
    return results;
  } catch (error) {
    sqlite.exec("ROLLBACK");
    throw new D1Error(error instanceof Error ? error.message : "SQL error", "sql");
  }
}

function measure(sqlite: DatabaseSync): number {
  const objects = sqlite.prepare("SELECT name FROM sqlite_master").all();
  return PAGE_BYTES * (1 + objects.length);
}

/** Creates an empty store; every database made in it lives in memory. */
export function memoryD1(): MemoryD1 {
  const databases: MemoryD1["databases"] = new Map();
  const sizes = new Map<string, number>();
  const open = (uuid: string): DatabaseSync => {
    const entry = databases.get(uuid);
    if (!entry) throw new D1Error("no such database", "platform");
    return entry.sqlite;
  };
  const store: MemoryD1 = {
    databases,
    creates: [],
    failCreate: { times: 0 },
    failBatch: { times: 0 },
    failSize: false,
    sqlite: open,
    setSize: (uuid, bytes) => {
      sizes.set(uuid, bytes);
    },
    create: async (name) => {
      store.creates.push(name);
      failWhenAsked(store.failCreate, "creating the database");
      const existing = [...databases].find(([, database]) => database.name === name);
      if (existing) return { uuid: existing[0], existed: true };
      return { uuid: addDatabase(databases, name), existed: false };
    },
    batch: async (uuid, statements) => {
      failWhenAsked(store.failBatch, "the query");
      return runTransaction(open(uuid), statements);
    },
    size: async (uuid) => {
      failWhenAsked({ times: store.failSize ? 1 : 0 }, "the size request");
      return sizes.get(uuid) ?? measure(open(uuid));
    },
  };
  return store;
}
