/** During a cutover nothing can write, to the application database or to a customer's, even outside HTTP. */
import { readFileSync, readdirSync } from "node:fs";

import { users } from "@schema";
import { expect, it, onTestFinished, vi } from "vitest";
import { sql } from "void/db";

import { db } from "@/server/database";
import { databaseStore } from "@/server/databases/current-store";
import { restStore } from "@/server/databases/customer-d1";
import type { DatabaseStore } from "@/server/databases/store";

import { testEnv } from "../../../support/clerk";
import { memoryD1 } from "../../../support/memory-d1";
import { installDatabases } from "../../../support/stores";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const FOLDERS = ["lib", "routes", "pages", "middleware", "email", "crons"];
const HANDLES = ["insert", "update", "delete", "transaction", "batch", "$client", "session"];
const WRITES = [
  "INSERT INTO users DEFAULT VALUES",
  "UPDATE users SET email='x'",
  "DELETE FROM users",
  "CREATE TABLE drift(x int)",
  "DROP TABLE users",
  "WITH changed AS (DELETE FROM users RETURNING *) SELECT * FROM changed",
  "SELECT 1; DELETE FROM users",
  "SELECT nextval('counter')",
  "SELECT 1 INTO new_table",
];
const blocked = { status: 503, code: "temporarily_read_only" };

/** Turns the cutover on until the test ends. */
function freeze(): void {
  Object.assign(testEnv, { CUTOVER_READ_ONLY: "on" });
  onTestFinished(() => {
    Reflect.deleteProperty(testEnv, "CUTOVER_READ_ONLY");
  });
}

/** One database in memory, in the store the application uses. */
async function installFrozen(): Promise<{ memory: DatabaseStore; uuid: string }> {
  const storage = memoryD1();
  const { uuid } = await storage.create("agenticid-db-frozen");
  installDatabases(storage);
  onTestFinished(() => {
    installDatabases(null);
  });
  const memory = databaseStore();
  if (!memory) throw new Error("no store is installed");
  freeze();
  return { memory, uuid };
}

const remoteStore = (): DatabaseStore =>
  restStore({ account: "fake", token: "fake" }, () => Promise.resolve(true));

/** The imports of a file that bring in the database without its guard. */
function unguardedImports(path: string): readonly string[] {
  const imports = readFileSync(path, "utf8").match(/import\s+[^;]*?from\s+["']void\/db["']/g) ?? [];
  return imports.filter((line) => /\b(db|createDb)\b|\*/.test(line.split(" from ")[0] ?? ""));
}

it("keeps unguarded handles out of application modules", () => {
  const files = FOLDERS.flatMap((folder) =>
    readdirSync(folder, { recursive: true, encoding: "utf8" }).map((file) => `${folder}/${file}`),
  );
  const sources = files.filter(
    (file) => /\.tsx?$/.test(file) && !file.includes(".test.") && file !== "lib/database.ts",
  );
  for (const file of sources) expect(unguardedImports(file), file).toEqual([]);
});

it("refuses writes to the application database", async () => {
  freeze();
  for (const key of HANDLES) {
    expect(() => {
      Reflect.get(db, key);
    }).toThrow(/Maintenance/);
  }
  for (const query of WRITES) {
    const runQuery = async (): Promise<void> => {
      await db.execute(sql.raw(query));
    };
    await expect(runQuery()).rejects.toMatchObject(blocked);
  }
  const hidden = async (): Promise<void> => {
    await db.select({ n: sql.raw("1; delete from users") }).from(users);
  };
  await expect(hidden()).rejects.toMatchObject(blocked);
  expect(await db.select().from(users)).toEqual([]);
});

it("refuses writes to the databases of customers, but not reads", async () => {
  const network = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("unexpected network request"));
  const { memory, uuid } = await installFrozen();
  for (const store of [remoteStore(), memory]) {
    for (const query of WRITES) {
      const batch = store.batch(uuid, [{ sql: "SELECT 1" }, { sql: query }]);
      await expect(batch).rejects.toMatchObject(blocked);
    }
    await expect(store.create("agenticid-db-new")).rejects.toMatchObject(blocked);
  }
  expect(await memory.batch(uuid, [{ sql: "SELECT 1 AS n" }])).toEqual([[{ n: 1 }]]);
  expect(network).not.toHaveBeenCalled();
  network.mockRestore();
});
