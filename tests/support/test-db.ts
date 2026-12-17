/**
 * In-memory SQLite standing in for D1 in tests: db/migrations applied, wrapped in Drizzle like `db` from "void/db".
 * Use it with: vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "../../db/schema";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../db/migrations");

export function createTestDb() {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    for (const statement of readFileSync(path.join(MIGRATIONS, file), "utf8").split("--> statement-breakpoint")) {
      if (statement.trim()) sqlite.exec(statement);
    }
  }
  const run = async (query: string, params: unknown[], method: "run" | "all" | "values" | "get") => {
    const statement = sqlite.prepare(query);
    if (method === "run") {
      statement.run(...(params as never[]));
      return { rows: [] };
    }
    statement.setReturnArrays(true);
    if (method === "get") return { rows: (statement.get(...(params as never[])) ?? undefined) as never };
    return { rows: statement.all(...(params as never[])) as never };
  };
  // db.batch is one transaction on D1: all statements or none.
  const db = drizzle(
    run,
    async (queries) => {
      sqlite.exec("BEGIN");
      try {
        const results = [];
        for (const q of queries) results.push(await run(q.sql, q.params, q.method));
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
    { schema },
  );
  return { db, sqlite };
}

/** Module replacement for "void/db": a fresh database per test file, plus the query helpers the app imports. */
export async function voidDbMock() {
  const drizzleOrm = await import("drizzle-orm");
  return { ...drizzleOrm, db: createTestDb().db };
}
