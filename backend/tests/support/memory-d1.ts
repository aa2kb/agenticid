/** An in-memory D1 per database for tests: node:sqlite files in memory, one transaction per batch, like D1's batch. */
import { DatabaseSync } from "node:sqlite";

import { D1Error } from "../../lib/databases/d1-error";
import type { DatabaseStore, Row, Statement } from "../../lib/databases/store";

export type MemoryD1 = DatabaseStore & {
  databases: Map<string, { name: string; sqlite: DatabaseSync }>;
  creates: string[];
  /** Fail the next create calls (a number: how many). */
  failCreate: { times: number };
  /** Fail the next batch calls to the database with this uuid (or any when null). */
  failBatch: { times: number };
  sqlite(uuid: string): DatabaseSync;
  setSize(uuid: string, bytes: number): void;
  failSize: boolean;
};

export function memoryD1(): MemoryD1 {
  const databases: MemoryD1["databases"] = new Map();
  const sizes = new Map<string, number>();
  const store: MemoryD1 = {
    databases,
    creates: [],
    failCreate: { times: 0 },
    failBatch: { times: 0 },
    failSize: false,
    sqlite: (uuid) => databases.get(uuid)!.sqlite,
    setSize: (uuid, bytes) => void sizes.set(uuid, bytes),
    async create(name) {
      store.creates.push(name);
      if (store.failCreate.times > 0) {
        store.failCreate.times -= 1;
        throw new D1Error("Cloudflare D1 refused creating the database (500)", "platform");
      }
      for (const [uuid, d] of databases) if (d.name === name) return { uuid, existed: true };
      const uuid = crypto.randomUUID();
      const sqlite = new DatabaseSync(":memory:");
      sqlite.exec("PRAGMA foreign_keys = ON");
      databases.set(uuid, { name, sqlite });
      return { uuid, existed: false };
    },
    async batch(uuid, statements: Statement[]) {
      if (store.failBatch.times > 0) {
        store.failBatch.times -= 1;
        throw new D1Error("Cloudflare D1 refused the query (500)", "platform");
      }
      const entry = databases.get(uuid);
      if (!entry) throw new D1Error("no such database", "platform");
      const { sqlite } = entry;
      sqlite.exec("BEGIN");
      try {
        const results: Row[][] = [];
        for (const s of statements) {
          const prepared = sqlite.prepare(s.sql);
          const params = (s.params ?? []) as never[];
          if (/^\s*(select|with|pragma)/i.test(s.sql) || /\breturning\b/i.test(s.sql)) {
            results.push(prepared.all(...params) as Row[]);
          } else {
            prepared.run(...params);
            results.push([]);
          }
        }
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw new D1Error(error instanceof Error ? error.message : "SQL error", "sql");
      }
    },
    async size(uuid) {
      if (store.failSize) {
        throw new D1Error("Cloudflare D1 refused the size request (500)", "platform");
      }
      return (
        sizes.get(uuid) ??
        4096 *
          (1 +
            [
              ...databases
                .get(uuid)!
                .sqlite.prepare("SELECT count(*) AS n FROM sqlite_master")
                .all(),
            ].length)
      );
    },
  };
  return store;
}
